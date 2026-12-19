"""Couche de cache Redis résiliente avec repli automatique en mémoire locale (TTL).

Compatible avec :
- Redis managé (Upstash Redis, Render Key Value, Redis Cloud) via `REDIS_URL`
- Redis local (`redis://localhost:6379/0`)
- Exécution sans Redis (repli transparent en mémoire thread-safe, zéro crash)
"""

from __future__ import annotations

import json
import threading
import time
from typing import Any, Optional

from app.config import settings


class ResilientCache:
    """Cache clé/valeur JSON utilisant Redis si disponible, sinon mémoire locale avec TTL."""

    def __init__(self, redis_url: str = "", default_ttl_sec: int = 300) -> None:
        self._redis_url = redis_url.strip()
        self._default_ttl_sec = max(1, int(default_ttl_sec))
        self._lock = threading.Lock()
        self._memory: dict[str, tuple[float, str]] = {}
        self._redis_client: Any = None
        self._backend: str = "memory"
        self._hits: int = 0
        self._misses: int = 0
        self._last_error: Optional[str] = None
        self._init_redis()

    def _init_redis(self) -> None:
        if not self._redis_url:
            self._backend = "memory"
            self._redis_client = None
            return
        try:
            import redis  # type: ignore

            client = redis.from_url(
                self._redis_url,
                decode_responses=True,
                socket_connect_timeout=1.5,
                socket_timeout=1.5,
                health_check_interval=30,
            )
            client.ping()
            self._redis_client = client
            self._backend = "redis"
            self._last_error = None
        except Exception as exc:
            self._redis_client = None
            self._backend = "memory"
            self._last_error = f"{type(exc).__name__}: {exc}"

    @property
    def backend_name(self) -> str:
        return self._backend

    def get_json(self, key: str) -> Optional[Any]:
        raw: Optional[str] = None
        if self._redis_client is not None:
            try:
                raw = self._redis_client.get(key)
            except Exception as exc:
                self._last_error = f"{type(exc).__name__}: {exc}"
                self._redis_client = None
                self._backend = "memory"

        if raw is None:
            now = time.time()
            with self._lock:
                entry = self._memory.get(key)
                if entry is not None:
                    expires_at, stored = entry
                    if expires_at > now:
                        raw = stored
                    else:
                        self._memory.pop(key, None)

        if raw is None:
            with self._lock:
                self._misses += 1
            return None

        try:
            parsed = json.loads(raw)
        except Exception:
            self.delete(key)
            with self._lock:
                self._misses += 1
            return None

        with self._lock:
            self._hits += 1
        return parsed

    def set_json(self, key: str, value: Any, ttl_sec: Optional[int] = None) -> None:
        ttl = max(1, int(ttl_sec if ttl_sec is not None else self._default_ttl_sec))
        try:
            serialized = json.dumps(value, ensure_ascii=False)
        except (TypeError, ValueError):
            return

        if self._redis_client is not None:
            try:
                self._redis_client.setex(key, ttl, serialized)
                return
            except Exception as exc:
                self._last_error = f"{type(exc).__name__}: {exc}"
                self._redis_client = None
                self._backend = "memory"

        with self._lock:
            self._memory[key] = (time.time() + ttl, serialized)
            # Garde-fou taille mémoire sur plan gratuit Render
            if len(self._memory) > 512:
                now = time.time()
                expired = [k for k, (exp, _) in self._memory.items() if exp <= now]
                for k in expired:
                    self._memory.pop(k, None)
                if len(self._memory) > 512:
                    oldest_key = min(self._memory.items(), key=lambda item: item[1][0])[0]
                    self._memory.pop(oldest_key, None)

    def delete(self, key: str) -> None:
        if self._redis_client is not None:
            try:
                self._redis_client.delete(key)
            except Exception as exc:
                self._last_error = f"{type(exc).__name__}: {exc}"
        with self._lock:
            self._memory.pop(key, None)

    def delete_prefix(self, prefix: str) -> None:
        if self._redis_client is not None:
            try:
                keys = list(self._redis_client.scan_iter(match=f"{prefix}*"))
                if keys:
                    self._redis_client.delete(*keys)
            except Exception as exc:
                self._last_error = f"{type(exc).__name__}: {exc}"
        with self._lock:
            for k in [k for k in self._memory if k.startswith(prefix)]:
                self._memory.pop(k, None)

    def clear(self) -> None:
        self.delete_prefix("")
        with self._lock:
            self._memory.clear()
            self._hits = 0
            self._misses = 0

    def stats(self) -> dict[str, Any]:
        with self._lock:
            now = time.time()
            mem_entries = sum(1 for exp, _ in self._memory.values() if exp > now)
            hits = self._hits
            misses = self._misses
        total = hits + misses
        return {
            "backend": self._backend,
            "redis_configured": bool(self._redis_url),
            "redis_connected": self._redis_client is not None,
            "hits": hits,
            "misses": misses,
            "hit_rate_pct": round((hits / total) * 100, 1) if total else 0.0,
            "memory_entries": mem_entries,
        }


_cache_instance: Optional[ResilientCache] = None


def get_cache() -> ResilientCache:
    global _cache_instance
    if _cache_instance is None:
        _cache_instance = ResilientCache(
            redis_url=settings.redis_url,
            default_ttl_sec=settings.cache_default_ttl_sec,
        )
    return _cache_instance

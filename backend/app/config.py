"""Configuration centrale du backend Sankofa Study (1ère D)."""

from __future__ import annotations

import os
import re
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BACKEND_DIR.parent
CURRICULUM_DIR = PROJECT_ROOT / "curriculum"
DATA_DIR = BACKEND_DIR / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)

APC_CURRICULUM_PATH = CURRICULUM_DIR / "apc_1d_maths.json"
SYNTHETIC_CLASS_PATH = CURRICULUM_DIR / "synthetic_class_80.json"
DEFAULT_DB_PATH = DATA_DIR / "sankofa.sqlite3"


def _load_dotenv_if_present() -> None:
    env_file = BACKEND_DIR / ".env"
    if not env_file.exists():
        return
    for raw_line in env_file.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip())


_load_dotenv_if_present()


def parse_cors_origins(raw_origins: str) -> tuple[list[str], str | None]:
    """Parse CORS_ORIGINS (ex: '*' ou 'http://localhost:5173,https://*.vercel.app')."""
    cleaned = [o.strip() for o in raw_origins.split(",") if o.strip()]
    if not cleaned or "*" in cleaned:
        return ["*"], None

    exact_origins: list[str] = []
    regex_parts: list[str] = []
    for origin in cleaned:
        if "*" in origin:
            escaped = re.escape(origin).replace(r"\*", ".*")
            regex_parts.append(f"^{escaped}$")
        else:
            exact_origins.append(origin)

    origin_regex = "|".join(regex_parts) if regex_parts else None
    return exact_origins, origin_regex


class Settings:
    """Paramètres d'exécution (avec bascule dynamique Kill-Switch)."""

    def __init__(self) -> None:
        self.kaggle_server_url: str = os.getenv("KAGGLE_SERVER_URL", "").rstrip("/")
        self.kaggle_api_key: str = os.getenv("KAGGLE_API_KEY", "")
        self.teacher_api_key: str = os.getenv("TEACHER_API_KEY", "").strip()
        self.redis_url: str = os.getenv("REDIS_URL", "").strip()
        self.cache_default_ttl_sec: int = int(os.getenv("CACHE_TTL_SEC", "300"))
        self.ai_mode: str = os.getenv("AI_MODE", "AUTO").upper()
        self.kaggle_timeout_sec: float = float(os.getenv("KAGGLE_TIMEOUT_SEC", "15.0"))
        self.kaggle_asr_timeout_sec: float = float(os.getenv("KAGGLE_ASR_TIMEOUT_SEC", "22.0"))
        self.kaggle_ocr_timeout_sec: float = float(os.getenv("KAGGLE_OCR_TIMEOUT_SEC", "28.0"))
        self.kill_switch_active: bool = False
        self.db_path: Path = Path(os.getenv("SANKOFA_DB_PATH", str(DEFAULT_DB_PATH)))
        self.cors_origins_raw: str = os.getenv("CORS_ORIGINS", "*")
        self.cors_allow_origins, self.cors_allow_origin_regex = parse_cors_origins(
            self.cors_origins_raw
        )

    @property
    def is_kaggle_enabled(self) -> bool:
        if self.kill_switch_active or self.ai_mode == "OFFLINE":
            return False
        return bool(self.kaggle_server_url)


settings = Settings()

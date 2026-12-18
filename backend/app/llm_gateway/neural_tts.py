"""Synthèse vocale neurale française chaleureuse (Edge Neural TTS) avec horodatage mot-à-mot et cache disque.

Zéro coût API (0 FCFA), qualité studio naturelle pour captiver les élèves de 1ère D,
avec synchronisation milliseconde des sous-titres (`WordBoundary`) et repli hors-ligne gracieux.
"""

from __future__ import annotations

import asyncio
import base64
import hashlib
import json
import re


def normalize_french_math_for_tts(text: str) -> str:
    """Normalise les notations mathématiques en français oral naturel afin que la voix Olin FR
    prononce chaque mot ('cardinal', 'union', 'inter', 'factorielle', etc.) sans jamais sauter de symbole."""
    s = text.strip()
    # Card(...) -> cardinal de ...
    s = re.sub(r"\b[Cc]ard\s*\(", "cardinal de (", s)
    # Factorielles : n! ou 4!
    s = re.sub(r"\b([0-9]+|[a-zA-Z])!", r"factorielle \1", s)
    # Opérateurs & symboles mathématiques
    replacements = [
        ("∪", " union "),
        ("∩", " inter "),
        ("∅", " ensemble vide "),
        ("Ω", " oméga "),
        ("Δ", " delta "),
        ("ℝ²", " R deux "),
        ("ℝ³", " R trois "),
        ("ℝ", " grand R "),
        ("ℕ", " grand N "),
        ("ℤ", " grand Z "),
        ("∈", " appartient à "),
        ("∉", " n'appartient pas à "),
        ("≤", " inférieur ou égal à "),
        ("≥", " supérieur ou égal à "),
        ("≠", " différent de "),
        ("≈", " environ égal à "),
        ("×", " fois "),
        ("÷", " divisé par "),
        ("−", " moins "),
        ("√", " racine carrée de "),
        ("+∞", " plus l'infini "),
        ("-∞", " moins l'infini "),
        ("∞", " l'infini "),
        ("→", " tend vers "),
        ("⇒", " implique "),
        ("⇔", " équivaut à "),
        ("⊥", " perpendiculaire à "),
        ("∥", " parallèle à "),
        ("π", " pi "),
        ("²", " au carré"),
        ("³", " au cube"),
        ("·", " "),
    ]
    for src, dst in replacements:
        s = s.replace(src, dst)
    s = re.sub(r"\s+", " ", s).strip()
    return s

from pathlib import Path
from typing import Any, Optional

from app.config import settings

VOICE_CATALOG: dict[str, dict[str, str]] = {
    "olin": {
        "id": "olin",
        "voice_name": "fr-FR-RemyMultilingualNeural",
        "label": "Olin FR (Posé & précis)",
        "description": "Voix masculine naturelle, claire, légère et précise",
        "pitch": "-1Hz",
    },
    "vivienne": {
        "id": "vivienne",
        "voice_name": "fr-FR-VivienneMultilingualNeural",
        "label": "Vivienne (Chaleureuse)",
        "description": "Voix féminine naturelle, expressive et motivante",
        "pitch": "+0Hz",
    },
    "denise": {
        "id": "denise",
        "voice_name": "fr-FR-DeniseNeural",
        "label": "Denise (Pédagogique)",
        "description": "Voix féminine douce, claire et posée",
        "pitch": "+0Hz",
    },
    "henri": {
        "id": "henri",
        "voice_name": "fr-FR-HenriNeural",
        "label": "Henri (Posé)",
        "description": "Voix masculine chaleureuse et rassurante",
        "pitch": "-1Hz",
    },
}

DEFAULT_VOICE_KEY = "olin"
TTS_CACHE_DIR = Path(__file__).resolve().parents[2] / "data" / "tts_cache"


def list_neural_voices() -> list[dict[str, str]]:
    return [
        {
            "id": v["id"],
            "label": v["label"],
            "description": v["description"],
        }
        for v in VOICE_CATALOG.values()
    ]


def _cache_key(text: str, voice_key: str, rate: str) -> str:
    payload = f"{voice_key}|{rate}|{text.strip()}".encode("utf-8")
    return hashlib.sha256(payload).hexdigest()[:24]


async def _synthesize_edge_async(
    text: str,
    voice_name: str,
    rate: str,
    pitch: str,
) -> tuple[bytes, list[dict[str, Any]], int]:
    import edge_tts

    communicate = edge_tts.Communicate(
        text=text,
        voice=voice_name,
        rate=rate,
        pitch=pitch,
        boundary="WordBoundary",
    )
    audio_chunks: list[bytes] = []
    word_timings: list[dict[str, Any]] = []
    max_end_ms = 0

    async for chunk in communicate.stream():
        chunk_type = chunk.get("type")
        if chunk_type == "audio":
            data = chunk.get("data")
            if isinstance(data, (bytes, bytearray)):
                audio_chunks.append(bytes(data))
        elif chunk_type == "WordBoundary":
            # offset & duration sont exprimés en ticks de 100 ns (1 ms = 10_000 ticks)
            start_ms = int(chunk.get("offset", 0) // 10_000)
            dur_ms = int(chunk.get("duration", 0) // 10_000)
            end_ms = start_ms + max(40, dur_ms)
            word_text = str(chunk.get("text", "")).strip()
            if word_text:
                word_timings.append(
                    {
                        "word": word_text,
                        "start_ms": start_ms,
                        "end_ms": end_ms,
                    }
                )
                if end_ms > max_end_ms:
                    max_end_ms = end_ms

    audio_bytes = b"".join(audio_chunks)
    if not audio_bytes:
        raise RuntimeError("Flux audio Edge TTS vide")

    # Estimation de secours de la durée si aucun marqueur n'a été émis
    duration_ms = max_end_ms + 180 if max_end_ms > 0 else max(1500, int(len(text.split()) * 390))
    return audio_bytes, word_timings, duration_ms


async def synthesize_synced_tts(
    text: str,
    voice_key: str = DEFAULT_VOICE_KEY,
    rate: str = "+0%",
    timeout_sec: float = 7.0,
) -> Optional[dict[str, Any]]:
    """
    Synthétise une voix neurale française chaleureuse avec timings mot-à-mot.
    - Lit d'abord le cache disque (`backend/data/tts_cache/`) pour une latence < 2 ms et un usage hors-ligne.
    - Si Kill-Switch actif ou hors-ligne, renvoie None pour bascule transparente sur Web Speech API.
    """
    clean_text = normalize_french_math_for_tts(text)
    if not clean_text:
        return None

    voice_info = VOICE_CATALOG.get(voice_key, VOICE_CATALOG[DEFAULT_VOICE_KEY])
    safe_rate = rate if rate.endswith("%") and (rate.startswith("+") or rate.startswith("-")) else "+0%"
    key = _cache_key(clean_text, voice_info["id"], safe_rate)

    audio_path = TTS_CACHE_DIR / f"{key}.mp3"
    meta_path = TTS_CACHE_DIR / f"{key}.json"

    # 1. Lecture instantanée depuis le cache disque local (fonctionne même hors-ligne)
    if audio_path.exists() and meta_path.exists():
        try:
            audio_bytes = audio_path.read_bytes()
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
            if audio_bytes:
                return {
                    "status": "ok",
                    "engine": "edge_neural_tts_cache",
                    "voice": voice_info["id"],
                    "voice_label": voice_info["label"],
                    "mime_type": "audio/mpeg",
                    "audio_base64": base64.b64encode(audio_bytes).decode("ascii"),
                    "duration_ms": int(meta.get("duration_ms", 0)),
                    "word_timings": meta.get("word_timings", []),
                }
        except Exception:
            pass

    if settings.kill_switch_active:
        return None

    # 2. Synthèse Edge Neural TTS avec timeout strict
    try:
        audio_bytes, word_timings, duration_ms = await asyncio.wait_for(
            _synthesize_edge_async(
                text=clean_text,
                voice_name=voice_info["voice_name"],
                rate=safe_rate,
                pitch=voice_info["pitch"],
            ),
            timeout=timeout_sec,
        )
    except Exception:
        return None

    # 3. Persistance en cache disque pour les lectures suivantes
    try:
        TTS_CACHE_DIR.mkdir(parents=True, exist_ok=True)
        audio_path.write_bytes(audio_bytes)
        meta_path.write_text(
            json.dumps(
                {
                    "voice": voice_info["id"],
                    "duration_ms": duration_ms,
                    "word_timings": word_timings,
                },
                ensure_ascii=False,
            ),
            encoding="utf-8",
        )
    except Exception:
        pass

    return {
        "status": "ok",
        "engine": "edge_neural_tts",
        "voice": voice_info["id"],
        "voice_label": voice_info["label"],
        "mime_type": "audio/mpeg",
        "audio_base64": base64.b64encode(audio_bytes).decode("ascii"),
        "duration_ms": duration_ms,
        "word_timings": word_timings,
    }

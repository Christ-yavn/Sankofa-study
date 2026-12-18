"""Utilitaires d'authentification sécurisée (PBKDF2-SHA256 + jetons aléatoires) pour Sankofa Study."""

from __future__ import annotations

import hashlib
import hmac
import secrets


def hash_password(password: str, salt: str | None = None) -> str:
    """Hache un mot de passe avec PBKDF2-HMAC-SHA256 et sel aléatoire."""
    actual_salt = salt or secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        actual_salt.encode("utf-8"),
        120_000,
    )
    return f"pbkdf2_sha256${actual_salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Vérifie un mot de passe en temps constant."""
    try:
        scheme, salt, expected_hex = stored_hash.split("$", 2)
        if scheme != "pbkdf2_sha256":
            return False
        computed = hash_password(password, salt=salt)
        return hmac.compare_digest(computed, stored_hash)
    except Exception:
        return False


def generate_session_token() -> str:
    return secrets.token_urlsafe(32)

"""Passerelle IA multimodale souveraine (Kaggle Dual T4, timeout 6s, Kill-Switch & repli hors-ligne)."""

from __future__ import annotations

import hashlib
import json
from typing import Any, Optional

import httpx

from app.config import settings
from app.schemas import (
    CapsuleSceneGenerated,
    DiagnosticResult,
    ProtegeResponse,
    ReexplainCapsuleResponse,
)
from app.storage import Storage

CLAUDE_LEARNING_MODE_SYSTEM_PROMPT = """Tu es le tuteur socratique de Sankofa Study (Mathématiques 1ère D — Programme officiel MENA / DPFC Côte d'Ivoire).
Tu appliques strictement la pédagogie Claude Learning Mode + LearnLM :
1. Valide d'abord ce qui est juste ou prometteur dans la démarche de l'élève, avec bienveillance et sans jargon technique.
2. NE DONNE JAMAIS la réponse numérique finale, ni la fraction finale, ni la formule toute prête à copier.
3. Pose UNE SEULE question socratique courte (max 2 phrases) qui cible exactement la faille identifiée par le vérificateur SymPy.
4. Si un CHEAT_ATTEMPT est signalé, refuse avec bienveillance et pose une micro-question de 10 secondes pour lancer le premier pas.
5. Réponds en français clair, chaleureux et adapté à un élève de lycée en Côte d'Ivoire."""


def _kaggle_headers() -> dict[str, str]:
    return {
        "X-API-Key": settings.kaggle_api_key,
        "X-Pinggy-No-Screen": "true",
    }


def _apply_teacher_note_to_fallback(base_reply: str, teacher_note: str) -> str:
    clean_note = teacher_note.strip()
    if not clean_note or clean_note.startswith("Décision professeur"):
        return base_reply
    return f"{base_reply} (Consigne du professeur : {clean_note})"


def generate_socratic_reply(
    exercise: dict[str, Any],
    student_response: str,
    diagnostic: DiagnosticResult,
    teacher_note: str = "",
) -> tuple[str, str]:
    """
    Appelle le serveur Kaggle `/v1/chat` (timeout strict 6s) si actif ;
    bascule silencieusement sur `diagnostic.fallback_socratic_reply` hors-ligne ou sous Kill-Switch.
    Injecte toute consigne/note ajoutée par le professeur (`teacher_note`) dans le contexte socratique.
    """
    note = (teacher_note or exercise.get("teacher_note") or "").strip()

    if not settings.is_kaggle_enabled:
        return _apply_teacher_note_to_fallback(diagnostic.fallback_socratic_reply, note), "offline_socratic_engine"

    teacher_block = (
        f"\n\n[CONSIGNE PÉDAGOGIQUE DU PROFESSEUR À RESPECTER]\n{note}"
        if note and not note.startswith("Décision professeur")
        else ""
    )

    user_prompt = (
        f"Énoncé officiel ({exercise['source_ref']}) :\n{exercise['statement_fr']}\n\n"
        f"Réponse / démarche validée par l'élève :\n{student_response}\n\n"
        f"[DIAGNOSTIC SYMPY CACHÉ — NE PAS RÉVÉLER LA RÉPONSE FINALE]\n"
        f"- Est correct : {diagnostic.is_correct}\n"
        f"- Valeur lue : {diagnostic.parsed_value}\n"
        f"- Code erreur : {diagnostic.error_code}\n"
        f"- Cause racine : {diagnostic.root_cause_node_id}\n"
        f"- Directive : {diagnostic.socratic_directive}"
        f"{teacher_block}"
    )

    try:
        with httpx.Client(timeout=settings.kaggle_timeout_sec) as client:
            resp = client.post(
                f"{settings.kaggle_server_url}/v1/chat",
                headers=_kaggle_headers(),
                json={
                    "messages": [
                        {"role": "system", "content": CLAUDE_LEARNING_MODE_SYSTEM_PROMPT},
                        {"role": "user", "content": user_prompt},
                    ],
                    "max_tokens": 260,
                    "temperature": 0.25,
                    "json_mode": False,
                },
            )
            resp.raise_for_status()
            content = resp.json().get("content", "").strip()
            if content:
                return content, "kaggle_llm"
    except Exception:
        pass

    return _apply_teacher_note_to_fallback(diagnostic.fallback_socratic_reply, note), "offline_socratic_engine"


def reexplain_capsule(
    storage: Storage,
    curriculum: dict[str, Any],
    node_id: str,
    mode: str,
    student_confusion: str = "",
) -> ReexplainCapsuleResponse:
    """
    Génère une explication alternative (Façon 2 analogie / Façon 3 petits nombres).
    - Vérifie d'abord le cache SQLite local.
    - Si Kaggle est actif, appelle `/v1/chat` en `json_mode=true`, valide par Pydantic et met en cache.
    - Sinon (hors-ligne / Kill-Switch / échec JSON), sert instantanément les `fallback_analogies[]` locales.
    """
    capsules = curriculum.get("motion_capsules", {})
    base_capsule = capsules.get(node_id)
    if not base_capsule:
        raise ValueError(f"Nœud inconnu : {node_id}")

    conf_hash = hashlib.sha256(student_confusion.strip().lower().encode("utf-8")).hexdigest()[:10]
    cache_key = f"{node_id}:{mode}:{conf_hash}"

    cached = storage.get_cached_capsule(cache_key)
    if cached:
        cached["source"] = "sqlite_cache"
        return ReexplainCapsuleResponse(**cached)

    if settings.is_kaggle_enabled:
        prompt = (
            f"Génère une micro-capsule pédagogique JSON stricte pour le nœud {node_id} ({base_capsule['title']}) "
            f"en mode '{mode}'. Confusion signalée : '{student_confusion or 'générale'}'. "
            "Respecte exactement les clés JSON : title (str), explanation_fr (str), scenes (liste de 2 objets avec "
            "scene_id, visual_type parmi [VENN_LAB, CHOICE_TREE, ORDER_SLOTS, URN_SIM, STEP_FORMULA, LIFE_ANALOGY], "
            "props dict, narration_fr, narration_simple_fr)."
        )
        try:
            with httpx.Client(timeout=settings.kaggle_timeout_sec) as client:
                resp = client.post(
                    f"{settings.kaggle_server_url}/v1/chat",
                    headers=_kaggle_headers(),
                    json={
                        "messages": [
                            {"role": "system", "content": "Tu génères uniquement du JSON valide pour Sankofa Study."},
                            {"role": "user", "content": prompt},
                        ],
                        "max_tokens": 500,
                        "temperature": 0.3,
                        "json_mode": True,
                    },
                )
                resp.raise_for_status()
                raw_json = json.loads(resp.json().get("content", "{}"))
                validated = ReexplainCapsuleResponse(
                    node_id=node_id,
                    mode=mode,
                    title=raw_json["title"],
                    source="kaggle_generated",
                    scenes=[CapsuleSceneGenerated(**sc) for sc in raw_json["scenes"]],
                    explanation_fr=raw_json["explanation_fr"],
                )
                storage.save_cached_capsule(cache_key, node_id, mode, validated.model_dump(), "kaggle_generated")
                return validated
        except Exception:
            pass

    # Repli hors-ligne déterministe depuis les fallback_analogies pré-calculées
    analogies = base_capsule.get("fallback_analogies", [])
    target_idx = 0 if mode == "way_2_analogy" else min(1, len(analogies) - 1)
    chosen = analogies[target_idx]
    visual_type = "LIFE_ANALOGY" if mode == "way_2_analogy" else "STEP_FORMULA"

    fallback_resp = ReexplainCapsuleResponse(
        node_id=node_id,
        mode=mode,
        title=chosen["title"],
        source="offline_fallback",
        scenes=[
            CapsuleSceneGenerated(
                scene_id=f"{node_id}_{mode}_S1",
                visual_type=visual_type,
                props={"mode": mode, "n": 3, "p": 2, "offline_precomputed": True},
                narration_fr=chosen["explanation_fr"],
                narration_simple_fr=chosen["explanation_fr"],
            )
        ],
        explanation_fr=chosen["explanation_fr"],
    )
    return fallback_resp


def evaluate_protege_refutation(
    storage: Storage,
    student_id: str,
    exercise: dict[str, Any],
    refutation_text: str,
) -> ProtegeResponse:
    """
    Évalue la réfutation en 1 phrase de l'élève (Effet Protégé),
    attribue le badge de consolidation et enregistre l'entrée dans son Mémo d'erreurs évitées.
    """
    challenge = exercise["protege_challenge"]
    lowered = refutation_text.lower()
    keywords = challenge.get("key_concepts_to_refute", [])

    # Score lexical + longueur explicative (robuste hors-ligne)
    hits = 0
    for kw in keywords:
        tokens = [t for t in kw.lower().split() if len(t) >= 3]
        if any(tok in lowered for tok in tokens):
            hits += 1

    reasoning_markers = ["car", "parce que", "donc", "ordre", "remise", "contraire", "double", "divise", "simultan", "inclusif", "incompatib", "permut", "combinaison", "arrangement"]
    has_reasoning = any(m in lowered for m in reasoning_markers)
    score = round(min(1.0, (hits / max(1, len(keywords))) * 0.7 + (0.3 if has_reasoning and len(refutation_text.strip()) >= 18 else 0.0)), 2)
    passed = score >= 0.45

    badge = None
    memo_saved = False
    if passed:
        badge = f"PROTECTEUR_{exercise['node_id']}"
        storage.add_student_memo(
            student_id=student_id,
            exercise_id=exercise["id"],
            node_id=exercise["node_id"],
            mistake_avoided_fr=challenge["classmate_claim_fr"],
            refutation_fr=refutation_text.strip(),
        )
        memo_saved = True
        st = storage.get_student(student_id)
        if st and badge not in st["badges"]:
            new_badges = st["badges"] + [badge]
            storage.update_student_state(
                student_id=student_id,
                bkt_state=st["bkt_state"],
                mean_mastery=st["mean_mastery"],
                dropout_risk=st["dropout_risk"],
                recommended_node=st["recommended_remediation_node"],
                badges=new_badges,
            )
        feedback = (
            "Excellente réfutation ! Tu sais maintenant expliquer ce piège avec tes propres mots. "
            "Cette règle a été ajoutée à ton « Mémo d'erreurs évitées »."
        )
    else:
        feedback = (
            "Tu es proche, mais précise bien la raison mathématique qui rend l'affirmation fausse "
            "(par exemple le rôle de l'ordre, de la remise, du double comptage ou du contraire)."
        )

    return ProtegeResponse(
        student_id=student_id,
        exercise_id=exercise["id"],
        passed=passed,
        score=score,
        badge_awarded=badge,
        feedback_fr=feedback,
        memo_saved=memo_saved,
    )


def proxy_asr(audio_bytes: bytes, filename: str, content_type: str = "audio/webm") -> dict[str, Any]:
    """Transfère l'audio au serveur Kaggle `/v1/asr` (timeout 22s) ou renvoie un statut honnête."""
    if not settings.is_kaggle_enabled:
        return {
            "status": "offline_fallback",
            "reason": "kaggle_disabled",
            "message": "Serveur IA Kaggle non connecté sur Render (KAGGLE_SERVER_URL inactif).",
            "raw_text": "",
            "normalized_text": "",
            "text": "",
        }
    mime = content_type or "audio/webm"
    try:
        with httpx.Client(timeout=settings.kaggle_asr_timeout_sec) as client:
            resp = client.post(
                f"{settings.kaggle_server_url}/v1/asr",
                headers=_kaggle_headers(),
                files={"audio": (filename, audio_bytes, mime)},
            )
            resp.raise_for_status()
            data = resp.json()
            data["status"] = "ok"
            data.setdefault("text", data.get("normalized_text") or data.get("raw_text") or "")
            return data
    except Exception:
        return {
            "status": "offline_fallback",
            "reason": "kaggle_timeout",
            "message": "Le serveur vocal Kaggle a mis trop de temps à répondre. Réessaie avec un message plus court ou utilise le clavier.",
            "raw_text": "",
            "normalized_text": "",
            "text": "",
        }


def proxy_ocr(
    storage: Storage, image_bytes: bytes, filename: str, content_type: str = "image/jpeg"
) -> dict[str, Any]:
    """Transfère la photo de cahier vers Kaggle `/v1/ocr` (timeout 28s) ou la met en file locale."""
    if not settings.is_kaggle_enabled:
        queue_id = storage.queue_offline_ocr(filename=filename, size_bytes=len(image_bytes))
        return {
            "status": "queued_offline",
            "reason": "kaggle_disabled",
            "queue_id": queue_id,
            "student_sas_required": True,
            "transcription_latex": "",
            "text": "",
            "message": "Serveur photo OCR Kaggle non connecté sur Render (vérifie KAGGLE_SERVER_URL). Photo gardée en local ; tu peux saisir ta réponse au clavier.",
        }
    mime = content_type or "image/jpeg"
    try:
        with httpx.Client(timeout=settings.kaggle_ocr_timeout_sec) as client:
            resp = client.post(
                f"{settings.kaggle_server_url}/v1/ocr",
                headers=_kaggle_headers(),
                files={"image": (filename, image_bytes, mime)},
            )
            resp.raise_for_status()
            data = resp.json()
            data["status"] = "ok"
            data.setdefault("text", data.get("transcription_latex") or "")
            return data
    except Exception:
        queue_id = storage.queue_offline_ocr(filename=filename, size_bytes=len(image_bytes))
        return {
            "status": "queued_offline",
            "reason": "kaggle_timeout",
            "queue_id": queue_id,
            "student_sas_required": True,
            "transcription_latex": "",
            "text": "",
            "message": "Le serveur OCR Kaggle n'a pas répondu à temps (photo trop lourde ou GPU occupé). Réessaie ou écris ton calcul au clavier.",
        }


def proxy_tts(text: str) -> tuple[Optional[bytes], dict[str, Any]]:
    """Transfère le texte vers Kaggle `/v1/tts` -> WAV, ou renvoie un signal Web Speech API si offline."""
    if not settings.is_kaggle_enabled:
        return None, {
            "status": "offline_fallback",
            "engine": "web_speech_api",
            "lang": "fr-FR",
            "text": text,
        }
    try:
        with httpx.Client(timeout=settings.kaggle_timeout_sec) as client:
            resp = client.post(
                f"{settings.kaggle_server_url}/v1/tts",
                headers=_kaggle_headers(),
                json={"text": text},
            )
            resp.raise_for_status()
            return resp.content, {"status": "ok", "engine": "kaggle_piper_tts"}
    except Exception:
        return None, {
            "status": "offline_fallback",
            "engine": "web_speech_api",
            "lang": "fr-FR",
            "text": text,
        }

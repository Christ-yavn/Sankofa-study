"""Point d'entrée FastAPI du backend Sankofa Study (Édition 1ère D — Mathématiques Côte d'Ivoire)."""

from __future__ import annotations

import copy
import csv
import hashlib
import hmac
import io
import json
import time
from typing import Any, Literal

from fastapi import Depends, FastAPI, File, Header, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response

from app.cache import get_cache
from app.cognitive.causal_bkt import CAUSAL_PREREQS, compute_node_state, update_causal_bkt
from app.cognitive.lesson_pdf import generate_lesson_official_pdf
from app.cognitive.class_clustering import (
    compute_class_overview,
    generate_student_memo_pdf,
    generate_teacher_worksheets_pdf,
)
from app.config import settings
from app.llm_gateway.neural_tts import list_neural_voices, synthesize_synced_tts
from app.llm_gateway.socratic_engine import (
    evaluate_protege_refutation,
    generate_socratic_reply,
    proxy_asr,
    proxy_ocr,
    proxy_tts,
    reexplain_capsule,
)
from app.neuro_symbolic.math_engine import verify_student_attempt
from app.schemas import (
    AttemptRequest,
    AuthLoginRequest,
    AuthRegisterRequest,
    AttemptResponse,
    ContestRequest,
    CreateStudentRequest,
    KillSwitchRequest,
    ProtegeRequest,
    ProtegeResponse,
    ReexplainCapsuleResponse,
    ReexplainRequest,
    ResolveContestationRequest,
    SyncEvent,
    SyncEventsRequest,
    TeacherOverrideRequest,
    ThermometerRequest,
    TTSProxyRequest,
)
from app.storage import Storage, generate_uuidv7, get_storage
from app.sync.crdt_merge import merge_crdt_events

app = FastAPI(
    title="Sankofa Study (1ère D) — Backend Neuro-Symbolique & Supervision",
    version="1.0.0",
    description="Plateforme éducative souveraine 1ère D Côte d'Ivoire (MENA / DPFC — NAWEIL Hackathon 2026).",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_allow_origins,
    allow_origin_regex=settings.cors_allow_origin_regex,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_ACTION_TO_STATUS = {
    "VALIDATE": "VALIDATED_BY_TEACHER",
    "EDIT": "EDITED_BY_TEACHER",
    "INVALIDATE": "INVALIDATED_BY_TEACHER",
}


def _build_effective_curriculum(storage: Storage) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """
    Fusionne systématiquement les overrides SQLite actifs (content_overrides)
    dans les capsules et exercices renvoyés à l'élève.
    """
    curriculum = copy.deepcopy(storage.load_curriculum())
    overrides = storage.get_all_overrides()
    by_entity = {ov["entity_id"]: ov for ov in overrides}

    for node_id, capsule in curriculum.get("motion_capsules", {}).items():
        ov = (
            by_entity.get(f"CAPSULE_{node_id}")
            or by_entity.get(node_id)
            or by_entity.get(f"CAPSULE_{node_id}_EXPLANATION")
        )
        if not ov:
            continue
        action = str(ov.get("action", "VALIDATE")).upper()
        status = _ACTION_TO_STATUS.get(action, "VALIDATED_BY_TEACHER")
        capsule["validation_status"] = status
        capsule["teacher_note"] = ov.get("teacher_note", "")
        capsule["updated_at"] = ov.get("updated_at")
        if action == "EDIT":
            content = str(ov.get("content_fr", "")).strip()
            if content:
                lines = [ln.strip() for ln in content.splitlines() if ln.strip()]
                capsule["intro_tutor_3lines"] = lines or [content]
            capsule["teacher_edited"] = True
            capsule["is_blocked_by_teacher"] = False
            capsule["block_reason"] = None
        elif action == "INVALIDATE":
            capsule["is_blocked_by_teacher"] = True
            capsule["block_reason"] = (
                str(ov.get("teacher_note", "")).strip()
                or "Ce contenu est en cours de révision par votre professeur."
            )
        else:
            capsule["is_blocked_by_teacher"] = False
            capsule["block_reason"] = None

    for ex in curriculum.get("exercises", []):
        ov = by_entity.get(ex["id"])
        if not ov:
            continue
        action = str(ov.get("action", "VALIDATE")).upper()
        status = _ACTION_TO_STATUS.get(action, "VALIDATED_BY_TEACHER")
        ex["validation_status"] = status
        ex["teacher_note"] = ov.get("teacher_note", "")
        ex["updated_at"] = ov.get("updated_at")
        if action == "EDIT":
            content = str(ov.get("content_fr", "")).strip()
            if content:
                ex["statement_fr"] = content
            ex["teacher_edited"] = True
            ex["is_blocked_by_teacher"] = False
            ex["block_reason"] = None
        elif action == "INVALIDATE":
            ex["is_blocked_by_teacher"] = True
            ex["block_reason"] = (
                str(ov.get("teacher_note", "")).strip()
                or "Cet exercice est en cours de révision par votre professeur."
            )
        else:
            ex["is_blocked_by_teacher"] = False
            ex["block_reason"] = None

    return curriculum, overrides


def _get_exercise_or_404(exercise_id: str) -> dict[str, Any]:
    curriculum, _ = _build_effective_curriculum(get_storage())
    for ex in curriculum.get("exercises", []):
        if ex["id"] == exercise_id:
            return ex
    raise HTTPException(status_code=404, detail=f"Exercice introuvable : {exercise_id}")


def verify_teacher_api_key(
    x_teacher_key: str | None = Header(default=None, alias="X-Teacher-Key"),
) -> None:
    """Protège les routes Prof/Admin par `X-Teacher-Key` uniquement si `TEACHER_API_KEY` est configurée."""
    expected = settings.teacher_api_key
    if not expected:
        return
    if not x_teacher_key or not hmac.compare_digest(x_teacher_key, expected):
        raise HTTPException(
            status_code=401,
            detail="Accès professeur/admin protégé : header X-Teacher-Key invalide ou manquant.",
        )


@app.get("/")
def root_healthcheck() -> dict[str, str]:
    return {
        "service": "Sankofa Study API",
        "status": "ok",
        "docs": "/docs",
    }


@app.get("/ping")
def ping_keepalive() -> dict[str, Any]:
    """Endpoint anti-veille ultra-léger (< 2 ms, sans accès SQLite)."""
    return {"ok": True, "ts": int(time.time())}


@app.get("/api/health")
def api_health() -> dict[str, Any]:
    storage = get_storage()
    return {
        "status": "ok",
        "ai_mode": settings.ai_mode,
        "kill_switch_active": settings.kill_switch_active,
        "kaggle_enabled": settings.is_kaggle_enabled,
        "synthetic_students_loaded": len(storage.get_synthetic_class_80()),
        "active_students_loaded": len(storage.get_active_students()),
        "cache": get_cache().stats(),
    }


@app.get("/api/curriculum")
def get_curriculum() -> dict[str, Any]:
    cache = get_cache()
    cached = cache.get_json("curriculum:effective")
    if isinstance(cached, dict):
        return cached
    storage = get_storage()
    effective_curriculum, overrides = _build_effective_curriculum(storage)
    payload = {
        **effective_curriculum,
        "active_teacher_overrides": overrides,
    }
    cache.set_json("curriculum:effective", payload, ttl_sec=300)
    return payload




@app.get("/api/student/{student_id}/progress")
def get_student_progress_endpoint(student_id: str) -> dict[str, Any]:
    storage = get_storage()
    return {
        "student_id": student_id,
        "progress": storage.get_student_node_progress(student_id),
    }


@app.post("/api/student/{student_id}/progress")
def upsert_student_progress_endpoint(student_id: str, payload: dict[str, Any]) -> dict[str, Any]:
    storage = get_storage()
    node_id = str(payload.get("node_id") or payload.get("nodeId") or "").strip()
    if not node_id:
        raise HTTPException(status_code=400, detail="node_id requis")
    record = storage.upsert_student_node_progress(
        student_id=student_id,
        node_id=node_id,
        video_completed=payload.get("videoCompleted"),
        thermometer_passed=payload.get("thermometerPassed"),
        td_completed=payload.get("tdCompleted"),
        protege_consolidated=payload.get("protegeConsolidated"),
    )
    get_cache().delete_prefix("teacher:")
    return {"status": "ok", "student_id": student_id, "record": record}


@app.get("/api/student/{student_id}/profile")
def get_student_profile(student_id: str) -> dict[str, Any]:
    storage = get_storage()
    student = storage.get_student(student_id)
    if not student:
        raise HTTPException(status_code=404, detail=f"Profil élève introuvable : {student_id}")

    nodes_detailed = {
        nid: compute_node_state(nid, student["bkt_state"].get(nid, {})).model_dump()
        for nid in CAUSAL_PREREQS
    }
    return {
        **student,
        "nodes_detailed": nodes_detailed,
        "memos": storage.get_student_memos(student_id),
        "contestations": storage.get_contestations(student_id),
    }


@app.post("/api/student/{student_id}/thermometer")
def submit_thermometer(student_id: str, req: ThermometerRequest) -> dict[str, Any]:
    storage = get_storage()
    student = storage.get_student(student_id)
    if not student:
        raise HTTPException(status_code=404, detail=f"Profil élève introuvable : {student_id}")

    capsule = storage.load_curriculum()["motion_capsules"].get(req.node_id)
    if not capsule:
        raise HTTPException(status_code=404, detail=f"Capsule introuvable : {req.node_id}")

    thermo = capsule["illusion_thermometer"]
    is_correct = req.selected_index == int(thermo["correct_index"])

    new_bkt, updated_node, dropout_risk, recommendation = update_causal_bkt(
        bkt_state=student["bkt_state"],
        attempted_node_id=req.node_id,
        is_correct=is_correct,
        root_cause_node_id=None if is_correct else req.node_id,
    )
    mean_mastery = sum(compute_node_state(nid, new_bkt[nid]).p_mastery for nid in CAUSAL_PREREQS) / len(CAUSAL_PREREQS)
    storage.update_student_state(
        student_id=student_id,
        bkt_state=new_bkt,
        mean_mastery=mean_mastery,
        dropout_risk=dropout_risk,
        recommended_node=recommendation.target_node_id,
    )
    storage.append_event(
        event_id=generate_uuidv7(),
        device_id="web-client-local",
        lamport_ts=1,
        actor_role="STUDENT",
        entity_type="THERMOMETER_CHECK",
        entity_id=req.node_id,
        payload={"student_id": student_id, "is_correct": is_correct, "response_time_sec": req.response_time_sec},
    )
    get_cache().delete_prefix("teacher:")

    return {
        "node_id": req.node_id,
        "is_correct": is_correct,
        "feedback_fr": thermo["explanation_if_right"] if is_correct else thermo["explanation_if_wrong"],
        "updated_node": updated_node.model_dump(),
        "recommendation": recommendation.model_dump(),
    }


@app.post("/api/tutor/submit-attempt", response_model=AttemptResponse)
def submit_attempt(req: AttemptRequest) -> AttemptResponse:
    storage = get_storage()
    student = storage.get_student(req.student_id)
    if not student:
        raise HTTPException(status_code=404, detail=f"Profil élève introuvable : {req.student_id}")

    exercise = _get_exercise_or_404(req.exercise_id)
    diagnostic = verify_student_attempt(
        exercise=exercise,
        student_response=req.student_response,
        hint_level=req.hint_level,
    )
    tutor_reply, ai_source = generate_socratic_reply(
        exercise=exercise,
        student_response=req.student_response,
        diagnostic=diagnostic,
        teacher_note=str(exercise.get("teacher_note", "")),
    )

    new_bkt, updated_node, dropout_risk, recommendation = update_causal_bkt(
        bkt_state=student["bkt_state"],
        attempted_node_id=exercise["node_id"],
        is_correct=diagnostic.is_correct,
        root_cause_node_id=diagnostic.root_cause_node_id,
        cheat_attempt=diagnostic.cheat_attempt,
    )
    mean_mastery = sum(compute_node_state(nid, new_bkt[nid]).p_mastery for nid in CAUSAL_PREREQS) / len(CAUSAL_PREREQS)
    storage.update_student_state(
        student_id=req.student_id,
        bkt_state=new_bkt,
        mean_mastery=mean_mastery,
        dropout_risk=dropout_risk,
        recommended_node=recommendation.target_node_id,
    )
    storage.append_event(
        event_id=generate_uuidv7(),
        device_id=req.device_id,
        lamport_ts=1,
        actor_role="STUDENT",
        entity_type="ATTEMPT_SUBMITTED",
        entity_id=req.exercise_id,
        payload={
            "student_id": req.student_id,
            "student_response": req.student_response,
            "is_correct": diagnostic.is_correct,
            "error_code": diagnostic.error_code,
            "root_cause_node_id": diagnostic.root_cause_node_id,
            "cheat_attempt": diagnostic.cheat_attempt,
            "diagnosis_fr": diagnostic.diagnosis_fr,
            "tutor_reply": tutor_reply,
            "ai_source": ai_source,
        },
    )
    get_cache().delete_prefix("teacher:")

    return AttemptResponse(
        student_id=req.student_id,
        exercise_id=req.exercise_id,
        diagnostic=diagnostic,
        tutor_reply=tutor_reply,
        ai_source=ai_source,
        updated_node=updated_node,
        dropout_risk=dropout_risk,
        recommendation=recommendation,
        protege_challenge=exercise["protege_challenge"] if diagnostic.is_correct else None,
    )


@app.post("/api/tutor/protege", response_model=ProtegeResponse)
def submit_protege(req: ProtegeRequest) -> ProtegeResponse:
    storage = get_storage()
    if not storage.get_student(req.student_id):
        raise HTTPException(status_code=404, detail=f"Profil élève introuvable : {req.student_id}")
    exercise = _get_exercise_or_404(req.exercise_id)
    res = evaluate_protege_refutation(
        storage=storage,
        student_id=req.student_id,
        exercise=exercise,
        refutation_text=req.refutation_text,
    )
    storage.append_event(
        event_id=generate_uuidv7(),
        device_id="web-client-local",
        lamport_ts=1,
        actor_role="STUDENT",
        entity_type="PROTEGE_SUBMITTED",
        entity_id=req.exercise_id,
        payload={
            "student_id": req.student_id,
            "passed": res.passed,
            "score": res.score,
            "refutation_text": req.refutation_text,
            "badge_awarded": res.badge_awarded,
        },
    )
    get_cache().delete_prefix("teacher:")
    return res


@app.post("/api/tutor/contest")
def submit_contestation(req: ContestRequest) -> dict[str, Any]:
    storage = get_storage()
    if not storage.get_student(req.student_id):
        raise HTTPException(status_code=404, detail=f"Profil élève introuvable : {req.student_id}")
    cid = storage.add_contestation(
        student_id=req.student_id,
        target_node_id=req.target_node_id,
        reason_fr=req.reason_fr,
        requested_action=req.requested_action,
    )
    get_cache().delete_prefix("teacher:")
    return {
        "contestation_id": cid,
        "student_id": req.student_id,
        "target_node_id": req.target_node_id,
        "status": "RECORDED_FOR_TEACHER",
        "message_fr": "Ta contestation a bien été enregistrée et transmise au cockpit enseignant.",
    }


@app.post("/api/capsules/reexplain", response_model=ReexplainCapsuleResponse)
def reexplain_endpoint(req: ReexplainRequest) -> ReexplainCapsuleResponse:
    storage = get_storage()
    curriculum, _ = _build_effective_curriculum(storage)
    try:
        return reexplain_capsule(
            storage=storage,
            curriculum=curriculum,
            node_id=req.node_id,
            mode=req.mode,
            student_confusion=req.student_confusion,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/multimodal/asr")
async def multimodal_asr(audio: UploadFile = File(...)) -> dict[str, Any]:
    content = await audio.read()
    return proxy_asr(content, audio.filename or "audio.webm", audio.content_type or "audio/webm")


@app.post("/api/multimodal/ocr")
async def multimodal_ocr(image: UploadFile = File(...)) -> dict[str, Any]:
    content = await image.read()
    return proxy_ocr(get_storage(), content, image.filename or "cahier.jpg", image.content_type or "image/jpeg")


@app.get("/api/multimodal/tts/voices")
def multimodal_tts_voices() -> dict[str, Any]:
    return {"voices": list_neural_voices(), "default": "vivienne"}


@app.post("/api/multimodal/tts/synced")
async def multimodal_tts_synced(req: TTSProxyRequest) -> JSONResponse:
    cache = get_cache()
    cache_key = "tts:synced:" + hashlib.sha256(
        f"{req.voice}|{req.rate}|{req.text}".encode("utf-8")
    ).hexdigest()
    cached = cache.get_json(cache_key)
    if isinstance(cached, dict):
        return JSONResponse(status_code=200, content=cached)
    result = await synthesize_synced_tts(req.text, voice_key=req.voice, rate=req.rate)
    if result is not None:
        cache.set_json(cache_key, result, ttl_sec=3600)
        return JSONResponse(status_code=200, content=result)
    return JSONResponse(
        status_code=200,
        content={
            "status": "offline_fallback",
            "engine": "web_speech_api",
            "lang": "fr-FR",
            "voice": req.voice,
            "word_timings": [],
        },
    )


@app.post("/api/multimodal/tts")
def multimodal_tts(req: TTSProxyRequest) -> Response:
    wav_bytes, meta = proxy_tts(req.text)
    if wav_bytes is not None:
        return Response(content=wav_bytes, media_type="audio/wav")
    return JSONResponse(status_code=200, content=meta)


@app.post("/api/sync/events")
def sync_events(req: SyncEventsRequest) -> dict[str, Any]:
    res = merge_crdt_events(get_storage(), req.events)
    get_cache().delete("curriculum:effective")
    get_cache().delete_prefix("teacher:")
    return res


@app.get("/api/teacher/live-activity", dependencies=[Depends(verify_teacher_api_key)])
def teacher_live_activity(
    student_id: str | None = Query(default=None),
    scope: str = Query(default="simulation"),
) -> dict[str, Any]:
    """Suivi temps réel des élèves actifs (scope='real' pour MR KASSI FRANC, 'simulation' pour Prof Kouassi)."""
    clean_scope = "real" if scope.strip().lower() == "real" else "simulation"
    cache = get_cache()
    cache_key = f"teacher:live_activity:{clean_scope}"
    if student_id is None:
        cached = cache.get_json(cache_key)
        if isinstance(cached, dict):
            return cached
    storage = get_storage()
    active_raw = (
        storage.get_real_registered_students()
        if clean_scope == "real"
        else storage.get_active_students()
    )
    real_ids = {st["student_id"] for st in active_raw}
    active_students = []
    for st in active_raw:
        nodes_detailed = {
            nid: compute_node_state(nid, st["bkt_state"].get(nid, {})).model_dump()
            for nid in CAUSAL_PREREQS
        }
        active_students.append(
            {
                "student_id": st["student_id"],
                "display_name": st.get("display_name", st["student_id"]),
                "completed_modules_count": st.get("completed_modules_count", 0),
                "classe": st["classe"],
                "zone": st["zone"],
                "mean_mastery": st["mean_mastery"],
                "dropout_risk": st["dropout_risk"],
                "recommended_remediation_node": st["recommended_remediation_node"],
                "badges": st["badges"],
                "memos_count": len(storage.get_student_memos(st["student_id"])),
                "nodes_detailed": nodes_detailed,
                "updated_at": st["updated_at"],
            }
        )

    recent_attempts = storage.get_recent_student_attempts(student_id=student_id, limit=30)
    contestations = storage.get_contestations(student_id=student_id)
    if clean_scope == "real" and student_id is None:
        recent_attempts = [a for a in recent_attempts if a.get("student_id") in real_ids]
        contestations = [c for c in contestations if c.get("student_id") in real_ids]
    pending_count = sum(1 for c in contestations if c.get("status") == "RECORDED_FOR_TEACHER")

    payload = {
        "scope": clean_scope,
        "active_students": active_students,
        "recent_attempts": recent_attempts,
        "contestations": contestations,
        "pending_contestations_count": pending_count,
        "active_overrides_count": len(storage.get_all_overrides()),
    }
    if student_id is None:
        cache.set_json(cache_key, payload, ttl_sec=3 if clean_scope == "real" else 5)
    return payload


@app.post("/api/teacher/contestations/{contestation_id}/resolve", dependencies=[Depends(verify_teacher_api_key)])
def resolve_student_contestation(
    contestation_id: int, req: ResolveContestationRequest
) -> dict[str, Any]:
    storage = get_storage()
    updated = storage.resolve_contestation(
        contestation_id=contestation_id,
        decision=req.decision,
        teacher_reply_fr=req.teacher_reply_fr,
    )
    if not updated:
        raise HTTPException(
            status_code=404, detail=f"Contestation introuvable : {contestation_id}"
        )
    get_cache().delete_prefix("teacher:")
    return {"status": "ok", "contestation": updated}


@app.post("/api/teacher/students", dependencies=[Depends(verify_teacher_api_key)])
def create_teacher_student(req: CreateStudentRequest) -> dict[str, Any]:
    storage = get_storage()
    created = storage.create_active_student(
        student_id=req.student_id,
        classe=req.classe,
        zone=req.zone,
    )
    get_cache().delete_prefix("teacher:")
    return {"status": "ok", "student": created}


@app.get("/api/teacher/class-overview", dependencies=[Depends(verify_teacher_api_key)])
def teacher_class_overview(scope: str = Query(default="simulation")) -> dict[str, Any]:
    clean_scope = "real" if scope.strip().lower() == "real" else "simulation"
    cache = get_cache()
    cache_key = f"teacher:class_overview:{clean_scope}"
    cached = cache.get_json(cache_key)
    if isinstance(cached, dict):
        return cached
    storage = get_storage()
    if clean_scope == "real":
        students = storage.get_real_registered_students()
        active_students = students
        overview = compute_class_overview(students, is_synthetic=False)
    else:
        students = storage.get_synthetic_class_80()
        active_students = storage.get_active_students()
        overview = compute_class_overview(students, is_synthetic=True)
    contestations = storage.get_contestations()
    if clean_scope == "real":
        real_ids = {st["student_id"] for st in students}
        contestations = [c for c in contestations if c.get("student_id") in real_ids]
    overview["scope"] = clean_scope
    overview["active_students_count"] = len(active_students)
    overview["active_students"] = [
        {
            "student_id": st["student_id"],
            "display_name": st.get("display_name", st["student_id"]),
            "completed_modules_count": st.get("completed_modules_count", 0),
            "classe": st["classe"],
            "zone": st["zone"],
            "mean_mastery": st["mean_mastery"],
            "dropout_risk": st["dropout_risk"],
            "recommended_remediation_node": st["recommended_remediation_node"],
            "badges": st["badges"],
        }
        for st in active_students
    ]
    overview["teacher_overrides"] = storage.get_all_overrides()
    overview["conflict_audit_log"] = storage.get_conflict_audit_log()
    overview["student_contestations"] = contestations
    overview["pending_contestations_count"] = sum(
        1 for c in contestations if c.get("status") == "RECORDED_FOR_TEACHER"
    )
    cache.set_json(cache_key, overview, ttl_sec=5 if clean_scope == "real" else 30)
    return overview


@app.get("/api/teacher/worksheets/pdf", dependencies=[Depends(verify_teacher_api_key)])
def teacher_worksheets_pdf(scope: str = Query(default="simulation")) -> Response:
    clean_scope = "real" if scope.strip().lower() == "real" else "simulation"
    storage = get_storage()
    if clean_scope == "real":
        overview = compute_class_overview(storage.get_real_registered_students(), is_synthetic=False)
        filename = "sankofa_fiches_td_classe_reelle_1d.pdf"
    else:
        overview = compute_class_overview(storage.get_synthetic_class_80(), is_synthetic=True)
        filename = "sankofa_4_fiches_td_1d.pdf"
    effective_curriculum, _ = _build_effective_curriculum(storage)
    pdf_bytes = generate_teacher_worksheets_pdf(overview, effective_curriculum)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@app.get("/api/student/{student_id}/memo/pdf")
def student_memo_pdf(student_id: str) -> Response:
    storage = get_storage()
    student = storage.get_student(student_id)
    if not student:
        raise HTTPException(status_code=404, detail=f"Profil élève introuvable : {student_id}")
    memos = storage.get_student_memos(student_id)
    pdf_bytes = generate_student_memo_pdf(student, memos)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="memo_erreurs_{student_id}.pdf"'},
    )


@app.post("/api/teacher/overrides", dependencies=[Depends(verify_teacher_api_key)])
def teacher_override(req: TeacherOverrideRequest) -> dict[str, Any]:
    ev = SyncEvent(
        event_id=generate_uuidv7(),
        device_id="teacher-cockpit",
        lamport_ts=req.lamport_ts,
        actor_role="TEACHER",
        entity_type="CONTENT_OVERRIDE",
        entity_id=req.entity_id,
        payload={
            "action": req.action,
            "content_fr": req.content_fr,
            "teacher_note": req.teacher_note,
        },
    )
    res = merge_crdt_events(get_storage(), [ev])
    get_cache().delete("curriculum:effective")
    get_cache().delete_prefix("teacher:")
    return {"status": "ok", "event_id": ev.event_id, "merge_result": res}


@app.post("/api/admin/kill-switch", dependencies=[Depends(verify_teacher_api_key)])
def toggle_kill_switch(req: KillSwitchRequest) -> dict[str, Any]:
    settings.kill_switch_active = req.enabled
    return {
        "kill_switch_active": settings.kill_switch_active,
        "kaggle_enabled": settings.is_kaggle_enabled,
        "reason": req.reason,
        "mode": "OFFLINE_FALLBACK" if settings.kill_switch_active else settings.ai_mode,
    }


@app.post("/api/admin/simulate-conflict", dependencies=[Depends(verify_teacher_api_key)])
def simulate_conflict() -> dict[str, Any]:
    """Démonstration en direct du Scénario 6 : conflit CRDT AI_AUTO (lamport=20) vs TEACHER (lamport=15)."""
    storage = get_storage()
    entity_id = "CAPSULE_L2_V3_EXPLANATION"
    ev_ai = SyncEvent(
        event_id=generate_uuidv7(),
        device_id="kaggle-ai-worker",
        lamport_ts=20,
        actor_role="AI_AUTO",
        entity_type="CONTENT_OVERRIDE",
        entity_id=entity_id,
        payload={
            "action": "EDIT",
            "content_fr": "Suggestion IA automatique sur C(5,3).",
            "teacher_note": "Auto-généré",
        },
    )
    ev_teacher = SyncEvent(
        event_id=generate_uuidv7(),
        device_id="teacher-tablet-offline",
        lamport_ts=15,
        actor_role="TEACHER",
        entity_type="CONTENT_OVERRIDE",
        entity_id=entity_id,
        payload={
            "action": "VALIDATE",
            "content_fr": "Explication validée par le professeur de Maths 1ère D (MENA/DPFC).",
            "teacher_note": "Conforme au cours officiel",
        },
    )
    merge_res = merge_crdt_events(storage, [ev_ai, ev_teacher])
    get_cache().delete("curriculum:effective")
    get_cache().delete_prefix("teacher:")
    overrides = [o for o in storage.get_all_overrides() if o["entity_id"] == entity_id]
    return {
        "scenario": "CRDT_CONFLICT_AI_20_VS_TEACHER_15",
        "merge_result": merge_res,
        "winning_override": overrides[0] if overrides else None,
        "recent_conflicts": storage.get_conflict_audit_log()[:5],
    }


@app.get("/api/admin/export", dependencies=[Depends(verify_teacher_api_key)])
def admin_export(format: Literal["jsonld", "csv"] = Query(default="jsonld")) -> Response:
    storage = get_storage()
    students = storage.get_synthetic_class_80()
    overrides = storage.get_all_overrides()
    events = storage.get_all_events()
    conflicts = storage.get_conflict_audit_log()

    if format == "jsonld":
        doc = {
            "@context": {
                "@vocab": "https://schema.org/",
                "sankofa": "https://sankofa-study.ci/ns#",
                "is_synthetic": "sankofa:isSynthetic",
                "bkt_state": "sankofa:bktState",
            },
            "@type": "Dataset",
            "name": "Sankofa Study 1ère D — Export Souverain Ouvert",
            "license": "https://creativecommons.org/licenses/by-sa/4.0/",
            "is_synthetic": True,
            "students": students,
            "content_overrides": overrides,
            "events": events,
            "conflict_audit_log": conflicts,
        }
        return Response(
            content=json.dumps(doc, ensure_ascii=False, indent=2),
            media_type="application/ld+json",
            headers={"Content-Disposition": 'attachment; filename="sankofa_export_1d.jsonld"'},
        )

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "student_id",
            "is_synthetic",
            "classe",
            "zone",
            "mean_mastery",
            "dropout_risk",
            "recommended_remediation_node",
            "L2_V1",
            "L2_V2",
            "L2_V3",
            "L5_V1",
            "L5_V2",
            "L5_V3",
        ]
    )
    for st in students:
        row = [
            st["student_id"],
            st["is_synthetic"],
            st["classe"],
            st["zone"],
            st["mean_mastery"],
            st["dropout_risk"],
            st["recommended_remediation_node"],
        ]
        for nid in CAUSAL_PREREQS:
            ns = compute_node_state(nid, st["bkt_state"][nid])
            row.append(ns.p_mastery)
        writer.writerow(row)

    return Response(
        content=buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="sankofa_export_1d.csv"'},
    )


@app.post("/api/auth/register")
def auth_register(req: AuthRegisterRequest) -> dict[str, Any]:
    storage = get_storage()
    res, err = storage.register_user(
        username=req.username,
        password=req.password,
        classe=req.classe,
        role=req.role,
    )
    if err or not res:
        raise HTTPException(status_code=400, detail=err or "Impossible de créer ce compte.")
    get_cache().delete_prefix("teacher:")
    return {"status": "ok", **res}


@app.post("/api/auth/login")
def auth_login(req: AuthLoginRequest) -> dict[str, Any]:
    storage = get_storage()
    res = storage.authenticate_user(
        username=req.username,
        password=req.password,
        expected_role=req.role,
    )
    if not res:
        detail = (
            "Identifiants incorrects pour ce rôle. Vérifiez le choix Élève / Professeur."
            if req.role
            else "Nom d'utilisateur ou mot de passe incorrect."
        )
        raise HTTPException(status_code=401, detail=detail)
    return {"status": "ok", **res}


@app.get("/api/auth/me")
def auth_me(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    token = (authorization or "").replace("Bearer ", "").strip()
    user = get_storage().get_user_by_token(token)
    if not user:
        raise HTTPException(status_code=401, detail="Session expirée ou non authentifiée.")
    return {"status": "ok", "user": user}


@app.post("/api/auth/logout")
def auth_logout(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    token = (authorization or "").replace("Bearer ", "").strip()
    if token:
        get_storage().logout_token(token)
    return {"status": "ok"}


@app.get("/api/curriculum/lessons/{chapter_id}/pdf")
def lesson_official_pdf(chapter_id: str) -> Response:
    storage = get_storage()
    curriculum = storage.load_curriculum()
    chapter = next((c for c in curriculum.get("chapters", []) if c["id"] == chapter_id), None)
    if not chapter:
        raise HTTPException(status_code=404, detail=f"Leçon introuvable : {chapter_id}")
    pdf_bytes = generate_lesson_official_pdf(chapter)
    filename = f"cours_officiel_1ereD_{chapter_id}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="{filename}"'},
    )

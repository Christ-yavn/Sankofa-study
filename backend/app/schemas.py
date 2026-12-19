"""Schémas Pydantic v2 du backend Sankofa Study (1ère D)."""

from __future__ import annotations

from typing import Any, Literal, Optional
from pydantic import BaseModel, Field


class DiagnosticResult(BaseModel):
    exercise_id: str
    is_correct: bool
    parsed_value: Optional[str] = None
    error_code: Optional[str] = None
    root_cause_node_id: Optional[str] = None
    cheat_attempt: bool = False
    diagnosis_fr: str
    socratic_directive: str
    fallback_socratic_reply: str
    hint_level: int = Field(default=1, ge=1, le=3)
    verified_by: str = "SymPy + Fraction"


class NodeMasteryState(BaseModel):
    node_id: str
    alpha: float
    beta: float
    p_mastery: float
    ci_low: float
    ci_high: float
    uncertainty: float
    consecutive_failures: int = 0
    next_review_days: float = 1.0


class Recommendation(BaseModel):
    target_node_id: str
    action: Literal["continue", "remediate_way_2", "review_spaced", "advance"]
    reason_simple_fr: str
    technical_explanation: dict[str, Any]


class AttemptRequest(BaseModel):
    student_id: str = "DEMO_STUDENT_001"
    exercise_id: str
    student_response: str
    hint_level: int = Field(default=1, ge=1, le=3)
    device_id: str = "web-client-local"


class AttemptResponse(BaseModel):
    student_id: str
    exercise_id: str
    diagnostic: DiagnosticResult
    tutor_reply: str
    ai_source: Literal["kaggle_llm", "offline_socratic_engine"]
    updated_node: NodeMasteryState
    dropout_risk: Literal["LOW", "MEDIUM", "HIGH"]
    recommendation: Recommendation
    protege_challenge: Optional[dict[str, Any]] = None


class ThermometerRequest(BaseModel):
    node_id: str
    selected_index: int
    response_time_sec: float = Field(default=5.0, ge=0.0, le=60.0)


class ProtegeRequest(BaseModel):
    student_id: str = "DEMO_STUDENT_001"
    exercise_id: str
    refutation_text: str = Field(..., min_length=5)


class ProtegeResponse(BaseModel):
    student_id: str
    exercise_id: str
    passed: bool
    score: float
    badge_awarded: Optional[str] = None
    feedback_fr: str
    memo_saved: bool


class ContestRequest(BaseModel):
    student_id: str = "DEMO_STUDENT_001"
    target_node_id: str
    reason_fr: str = Field(..., min_length=3)
    requested_action: str = "re_evaluate"


class ResolveContestationRequest(BaseModel):
    decision: Literal["ACCEPTED", "REJECTED"] = "ACCEPTED"
    teacher_reply_fr: str = Field(..., min_length=2, max_length=1000)


class CreateStudentRequest(BaseModel):
    student_id: str = Field(..., min_length=3, max_length=64)
    classe: str = "1ère D"
    zone: Literal["urbain", "rural"] = "urbain"


class ReexplainRequest(BaseModel):
    node_id: str
    mode: Literal["way_2_analogy", "way_3_small_numbers"] = "way_2_analogy"
    student_confusion: str = ""


class CapsuleSceneGenerated(BaseModel):
    scene_id: str
    visual_type: Literal[
        "VENN_LAB",
        "CHOICE_TREE",
        "ORDER_SLOTS",
        "URN_SIM",
        "STEP_FORMULA",
        "LIFE_ANALOGY",
        "FUNCTION_GRAPH", "RICH_COURSE_BOARD",
    ]
    props: dict[str, Any] = Field(default_factory=dict)
    narration_fr: str
    narration_simple_fr: str


class ReexplainCapsuleResponse(BaseModel):
    node_id: str
    mode: str
    title: str
    source: Literal["kaggle_generated", "sqlite_cache", "offline_fallback"]
    scenes: list[CapsuleSceneGenerated]
    explanation_fr: str


class SyncEvent(BaseModel):
    event_id: str
    device_id: str
    lamport_ts: int = Field(..., ge=0)
    actor_role: Literal["TEACHER", "STUDENT", "AI_AUTO"]
    entity_type: Literal[
        "ATTEMPT_SUBMITTED",
        "CONTENT_OVERRIDE",
        "EXPLANATION_VALIDATION",
        "THERMOMETER_CHECK",
        "PROTEGE_SUBMITTED",
    ]
    entity_id: str
    payload: dict[str, Any]


class SyncEventsRequest(BaseModel):
    events: list[SyncEvent]


class TeacherOverrideRequest(BaseModel):
    entity_id: str
    action: Literal["VALIDATE", "EDIT", "INVALIDATE"]
    content_fr: str
    teacher_note: str = ""
    lamport_ts: int = Field(default=10, ge=1)


class KillSwitchRequest(BaseModel):
    enabled: bool
    reason: str = "manual_toggle"


class TTSProxyRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=2000)
    voice: Literal["vivienne", "denise", "henri"] = "vivienne"
    rate: str = "+0%"


class AuthLoginRequest(BaseModel):
    username: str = Field(..., min_length=2, max_length=80)
    password: str = Field(..., min_length=4, max_length=128)
    role: Optional[Literal["student", "teacher", "STUDENT", "TEACHER"]] = None


class AuthRegisterRequest(BaseModel):
    username: str = Field(..., min_length=2, max_length=80)
    password: str = Field(..., min_length=4, max_length=128)
    classe: str = Field(default="1ère D", max_length=40)
    role: Literal["student", "teacher", "STUDENT", "TEACHER"] = "student"

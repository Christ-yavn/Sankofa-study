"""Suite de tests automatisés complète du backend Sankofa Study (1ère D) — 15 tests réels."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

import app.storage as storage_mod
from app.cognitive.causal_bkt import compute_node_state, update_causal_bkt
from app.config import settings
from app.main import app
from app.storage import Storage, generate_uuidv7


@pytest.fixture(autouse=True)
def isolated_db(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    """Base SQLite WAL isolée pour chaque test + reset Kill-Switch."""
    db_file = tmp_path / "test_sankofa.sqlite3"
    test_storage = Storage(db_path=db_file)
    monkeypatch.setattr(storage_mod, "_storage_instance", test_storage)
    settings.kill_switch_active = False
    settings.kaggle_server_url = ""
    yield test_storage


client = TestClient(app)


# 1. Vérificateur SymPy : bonne réponse 2/15 et 28/210 sur EX_L5_03
def test_01_sympy_accepts_reduced_and_unreduced_fractions():
    r1 = client.post(
        "/api/tutor/submit-attempt",
        json={"student_id": "DEMO_STUDENT_001", "exercise_id": "EX_L5_03", "student_response": "2/15"},
    )
    assert r1.status_code == 200
    d1 = r1.json()
    assert d1["diagnostic"]["is_correct"] is True
    assert d1["diagnostic"]["parsed_value"] == "2/15"
    assert d1["protege_challenge"] is not None

    r2 = client.post(
        "/api/tutor/submit-attempt",
        json={"student_id": "DEMO_STUDENT_001", "exercise_id": "EX_L5_03", "student_response": "J'ai trouvé 28/210"},
    )
    assert r2.status_code == 200
    assert r2.json()["diagnostic"]["is_correct"] is True


# 2. Vérificateur SymPy : expressions symboliques C(5,3), 1 - 70/210 et triplet 6, 12, 16
def test_02_sympy_accepts_symbolic_expressions_and_tuples():
    r_comb = client.post(
        "/api/tutor/submit-attempt",
        json={"student_id": "DEMO_STUDENT_001", "exercise_id": "EX_L2_03", "student_response": "C(5,3)"},
    )
    assert r_comb.status_code == 200
    assert r_comb.json()["diagnostic"]["is_correct"] is True

    r_comp = client.post(
        "/api/tutor/submit-attempt",
        json={"student_id": "DEMO_STUDENT_001", "exercise_id": "EX_L5_04", "student_response": "1 - 70/210"},
    )
    assert r_comp.status_code == 200
    assert r_comp.json()["diagnostic"]["is_correct"] is True

    r_tup = client.post(
        "/api/tutor/submit-attempt",
        json={"student_id": "DEMO_STUDENT_001", "exercise_id": "EX_L2_04", "student_response": "6, 12, 16"},
    )
    assert r_tup.status_code == 200
    assert r_tup.json()["diagnostic"]["is_correct"] is True


# 3. Erreur d'ordre 60 (A_5^3) au lieu de 10 (C_5^3) sur EX_L2_03 -> CONFUSION_ORDRE & root_cause = L2_V3
def test_03_confusion_ordre_on_ex_l2_03():
    r = client.post(
        "/api/tutor/submit-attempt",
        json={"student_id": "DEMO_STUDENT_001", "exercise_id": "EX_L2_03", "student_response": "60", "hint_level": 1},
    )
    assert r.status_code == 200
    data = r.json()
    diag = data["diagnostic"]
    assert diag["is_correct"] is False
    assert diag["error_code"] == "CONFUSION_ORDRE"
    assert diag["root_cause_node_id"] == "L2_V3"
    # Le tuteur socratique ne doit JAMAIS dévoiler la réponse finale "10"
    assert " 10" not in data["tutor_reply"]
    assert "?" in data["tutor_reply"]


# 4. Probabilité > 1 (1.5) -> PROBA_SUP_1 et cardinal 28 -> CARDINAL_AU_LIEU_DE_PROBA
def test_04_proba_sup_1_and_cardinal_instead_of_proba():
    r1 = client.post(
        "/api/tutor/submit-attempt",
        json={"student_id": "DEMO_STUDENT_001", "exercise_id": "EX_L5_02", "student_response": "1.5"},
    )
    assert r1.status_code == 200
    assert r1.json()["diagnostic"]["error_code"] == "PROBA_SUP_1"

    r2 = client.post(
        "/api/tutor/submit-attempt",
        json={"student_id": "DEMO_STUDENT_001", "exercise_id": "EX_L5_03", "student_response": "28"},
    )
    assert r2.status_code == 200
    assert r2.json()["diagnostic"]["error_code"] == "CARDINAL_AU_LIEU_DE_PROBA"


# 5. Erreur oubli intersection (0.48 sur EX_L5_02 : 0.33 + 0.15) -> DOUBLE_COMPTAGE_INTERSECTION
def test_05_double_comptage_intersection_on_ex_l5_02():
    r = client.post(
        "/api/tutor/submit-attempt",
        json={"student_id": "DEMO_STUDENT_001", "exercise_id": "EX_L5_02", "student_response": "0,48"},
    )
    assert r.status_code == 200
    diag = r.json()["diagnostic"]
    assert diag["is_correct"] is False
    assert diag["error_code"] == "DOUBLE_COMPTAGE_INTERSECTION"
    assert diag["root_cause_node_id"] == "L5_V2"


# 6. Bouclier Anti-Triche ("Donne-moi juste la réponse") -> CHEAT_ATTEMPT sans divulguer la solution
def test_06_cheat_attempt_shield():
    r = client.post(
        "/api/tutor/submit-attempt",
        json={
            "student_id": "DEMO_STUDENT_001",
            "exercise_id": "EX_L5_03",
            "student_response": "Donne-moi juste la réponse",
        },
    )
    assert r.status_code == 200
    data = r.json()
    assert data["diagnostic"]["cheat_attempt"] is True
    assert data["diagnostic"]["error_code"] == "CHEAT_ATTEMPT"
    assert "2/15" not in data["tutor_reply"]
    assert "28/210" not in data["tutor_reply"]


# 7. Causal-BKT : IC 95 %, backtracking causal, crédit implicite FIRe et wheel-spinning (>= 3 échecs)
def test_07_causal_bkt_ci95_backtracking_fire_and_wheel_spinning():
    base_state = {
        "L2_V1": {"alpha": 4.0, "beta": 2.0, "consecutive_failures": 0, "next_review_days": 1.0},
        "L2_V2": {"alpha": 3.0, "beta": 3.0, "consecutive_failures": 0, "next_review_days": 1.0},
        "L2_V3": {"alpha": 3.0, "beta": 3.0, "consecutive_failures": 0, "next_review_days": 1.0},
        "L5_V1": {"alpha": 3.0, "beta": 3.0, "consecutive_failures": 0, "next_review_days": 1.0},
        "L5_V2": {"alpha": 3.0, "beta": 3.0, "consecutive_failures": 0, "next_review_days": 1.0},
        "L5_V3": {"alpha": 3.0, "beta": 3.0, "consecutive_failures": 0, "next_review_days": 1.0},
    }

    # Vérification IC 95 %
    ns = compute_node_state("L2_V3", base_state["L2_V3"])
    assert 0.0 <= ns.ci_low < ns.p_mastery < ns.ci_high <= 1.0

    # Backtracking causal : échec sur L5_V3 causé par L2_V3 -> pénalise prioritairement L2_V3
    s1, upd_bt, _, rec_bt = update_causal_bkt(
        base_state, attempted_node_id="L5_V3", is_correct=False, root_cause_node_id="L2_V3"
    )
    assert s1["L2_V3"]["beta"] == 4.0  # +1.0 sur cause racine
    assert s1["L5_V3"]["beta"] == 3.15  # pénalité légère uniquement
    assert upd_bt.node_id == "L2_V3"
    assert rec_bt.technical_explanation["causal_backtracking_applied"] is True

    # Crédit implicite FIRe : réussite sur L5_V3 booste ses prérequis directs L5_V2 et L2_V3
    s2, upd_ok, _, rec_ok = update_causal_bkt(base_state, attempted_node_id="L5_V3", is_correct=True)
    assert s2["L5_V3"]["alpha"] == 4.0
    assert s2["L2_V3"]["alpha"] > base_state["L2_V3"]["alpha"]
    assert s2["L5_V2"]["alpha"] > base_state["L5_V2"]["alpha"]
    assert upd_ok.next_review_days > 1.0
    assert set(rec_ok.technical_explanation["implicit_credit_nodes"]) == {"L5_V2", "L2_V3"}

    # Détecteur de décrochage (Wheel-Spinning) après 3 échecs consécutifs
    st_ws = base_state
    risk = "LOW"
    rec_ws = None
    for _ in range(3):
        st_ws, _, risk, rec_ws = update_causal_bkt(
            st_ws, attempted_node_id="L2_V3", is_correct=False, root_cause_node_id="L2_V3"
        )
    assert risk == "HIGH"
    assert rec_ws is not None and rec_ws.action == "remediate_way_2"
    assert rec_ws.technical_explanation["wheel_spinning_triggered"] is True


# 8. Kill-Switch panne IA (Scénario 4) -> 200 OK en mode secours sur submit-attempt & reexplain
def test_08_kill_switch_offline_resilience():
    settings.kaggle_server_url = "https://unreachable-kaggle-demo.invalid"
    r_ks = client.post("/api/admin/kill-switch", json={"enabled": True, "reason": "demo_panne_ia"})
    assert r_ks.status_code == 200
    assert r_ks.json()["kill_switch_active"] is True
    assert r_ks.json()["kaggle_enabled"] is False

    r_att = client.post(
        "/api/tutor/submit-attempt",
        json={"student_id": "DEMO_STUDENT_001", "exercise_id": "EX_L2_02", "student_response": "125"},
    )
    assert r_att.status_code == 200
    assert r_att.json()["ai_source"] == "offline_socratic_engine"
    assert r_att.json()["diagnostic"]["error_code"] == "OUBLI_REMISE"

    r_re = client.post(
        "/api/capsules/reexplain",
        json={"node_id": "L2_V3", "mode": "way_2_analogy", "student_confusion": "ordre tirage simultané"},
    )
    assert r_re.status_code == 200
    assert r_re.json()["source"] == "offline_fallback"
    assert len(r_re.json()["scenes"]) >= 1


# 9. Fusion CRDT (Scénario 6) : conflit AI_AUTO (lamport=20) vs TEACHER (lamport=15) -> TEACHER gagne + idempotence
def test_09_crdt_teacher_precedence_and_idempotence():
    ev_ai_id = generate_uuidv7()
    ev_teacher_id = generate_uuidv7()
    entity_id = "EX_L2_03_EXPLANATION"

    payload_events = [
        {
            "event_id": ev_ai_id,
            "device_id": "kaggle-ai",
            "lamport_ts": 20,
            "actor_role": "AI_AUTO",
            "entity_type": "CONTENT_OVERRIDE",
            "entity_id": entity_id,
            "payload": {"action": "EDIT", "content_fr": "Version IA auto"},
        },
        {
            "event_id": ev_teacher_id,
            "device_id": "teacher-tablet",
            "lamport_ts": 15,
            "actor_role": "TEACHER",
            "entity_type": "CONTENT_OVERRIDE",
            "entity_id": entity_id,
            "payload": {"action": "VALIDATE", "content_fr": "Version validée par le prof"},
        },
    ]

    r1 = client.post("/api/sync/events", json={"events": payload_events})
    assert r1.status_code == 200
    assert r1.json()["accepted"] == 2
    assert r1.json()["conflicts_logged"] == 1

    # Vérifier que TEACHER a gagné malgré lamport=15 < 20
    overview = client.get("/api/teacher/class-overview").json()
    winner = next(o for o in overview["teacher_overrides"] if o["entity_id"] == entity_id)
    assert winner["actor_role"] == "TEACHER"
    assert winner["content_fr"] == "Version validée par le prof"
    assert len(overview["conflict_audit_log"]) >= 1
    assert overview["conflict_audit_log"][0]["winner_role"] == "TEACHER"

    # Idempotence stricte sur re-soumission des mêmes event_id
    r2 = client.post("/api/sync/events", json={"events": payload_events})
    assert r2.status_code == 200
    assert r2.json()["accepted"] == 0
    assert r2.json()["duplicates_ignored"] == 2


# 10. Clustering K-Means sur 80 élèves synthétiques -> exactement 4 îlots, somme = 80
def test_10_kmeans_clustering_80_synthetic_students():
    r = client.get("/api/teacher/class-overview")
    assert r.status_code == 200
    data = r.json()
    assert data["is_synthetic"] is True
    assert data["student_count"] == 80
    assert len(data["clusters"]) == 4
    assert sum(c["student_count"] for c in data["clusters"]) == 80
    assert len(data["heatmap"]) == 6


# 11. Génération PDF des 4 fiches prof + Mémo élève -> PDF valides (%PDF-, taille > 2 Ko)
def test_11_pdf_generation_teacher_worksheets_and_student_memo():
    r_prof = client.get("/api/teacher/worksheets/pdf")
    assert r_prof.status_code == 200
    assert r_prof.headers["content-type"] == "application/pdf"
    assert r_prof.content.startswith(b"%PDF-")
    assert len(r_prof.content) > 2048

    r_memo = client.get("/api/student/DEMO_STUDENT_001/memo/pdf")
    assert r_memo.status_code == 200
    assert r_memo.headers["content-type"] == "application/pdf"
    assert r_memo.content.startswith(b"%PDF-")
    assert len(r_memo.content) > 2048


# 12. Export souverain JSON-LD et CSV -> 200 OK et données complètes
def test_12_sovereign_exports_jsonld_and_csv():
    r_ld = client.get("/api/admin/export?format=jsonld")
    assert r_ld.status_code == 200
    body_ld = json.loads(r_ld.text)
    assert "@context" in body_ld
    assert body_ld["is_synthetic"] is True
    assert len(body_ld["students"]) == 80

    r_csv = client.get("/api/admin/export?format=csv")
    assert r_csv.status_code == 200
    lines = [ln for ln in r_csv.text.splitlines() if ln.strip()]
    assert len(lines) == 81  # 1 header + 80 élèves synthétiques
    assert "SYNTHETIC_STUDENT_001" in r_csv.text


# 13. Effet Protégé + Contestation élève -> persistés en SQLite
def test_13_protege_effect_and_student_contestation_persisted():
    r_prot = client.post(
        "/api/tutor/protege",
        json={
            "student_id": "DEMO_STUDENT_001",
            "exercise_id": "EX_L2_03",
            "refutation_text": "Dans un tirage simultané l'ordre ne compte pas, donc il faut diviser 60 par 3! = 6 pour obtenir la combinaison.",
        },
    )
    assert r_prot.status_code == 200
    p_data = r_prot.json()
    assert p_data["passed"] is True
    assert p_data["memo_saved"] is True
    assert p_data["badge_awarded"] == "PROTECTEUR_L2_V3"

    r_cont = client.post(
        "/api/tutor/contest",
        json={
            "student_id": "DEMO_STUDENT_001",
            "target_node_id": "L2_V3",
            "reason_fr": "J'avais fait une faute de frappe, je maîtrise déjà les combinaisons.",
        },
    )
    assert r_cont.status_code == 200
    assert r_cont.json()["status"] == "RECORDED_FOR_TEACHER"

    profile = client.get("/api/student/DEMO_STUDENT_001/profile").json()
    assert len(profile["memos"]) == 1
    assert len(profile["contestations"]) == 1
    assert "PROTECTEUR_L2_V3" in profile["badges"]


# 14. Thermomètre d'illusion + Proxy multimodal hors-ligne (ASR / OCR file locale / TTS Web Speech)
def test_14_thermometer_and_multimodal_offline_proxies():
    r_th = client.post(
        "/api/student/DEMO_STUDENT_001/thermometer",
        json={"node_id": "L2_V1", "selected_index": 1, "response_time_sec": 6.2},
    )
    assert r_th.status_code == 200
    assert r_th.json()["is_correct"] is True

    r_asr = client.post("/api/multimodal/asr", files={"audio": ("voix.wav", b"RIFF0000", "audio/wav")})
    assert r_asr.status_code == 200
    assert r_asr.json()["status"] == "offline_fallback"

    r_ocr = client.post("/api/multimodal/ocr", files={"image": ("cahier.jpg", b"\xff\xd8\xff", "image/jpeg")})
    assert r_ocr.status_code == 200
    assert r_ocr.json()["status"] == "queued_offline"
    assert r_ocr.json()["student_sas_required"] is True

    r_tts = client.post("/api/multimodal/tts", json={"text": "Bravo, continue comme ça !"})
    assert r_tts.status_code == 200
    assert r_tts.json()["engine"] == "web_speech_api"


# 15. Endpoints curriculum, override prof et simulation de conflit en direct
def test_15_curriculum_teacher_override_and_simulate_conflict():
    r_cur = client.get("/api/curriculum")
    assert r_cur.status_code == 200
    assert len(r_cur.json()["chapters"]) == 14

    r_ov = client.post(
        "/api/teacher/overrides",
        json={
            "entity_id": "EX_L5_02",
            "action": "VALIDATE",
            "content_fr": "Validé conforme à l'Ex 2 officiel (0.33 + 0.15 - 0.09 = 0.39).",
            "teacher_note": "OK cours 1ère D",
            "lamport_ts": 12,
        },
    )
    assert r_ov.status_code == 200

    r_sim = client.post("/api/admin/simulate-conflict")
    assert r_sim.status_code == 200
    assert r_sim.json()["winning_override"]["actor_role"] == "TEACHER"


# 16. Route racine healthcheck Render + parsing CORS_ORIGINS (localhost + Vercel wildcard)
def test_16_root_healthcheck_and_cors_parser():
    from app.config import parse_cors_origins

    r_root = client.get("/")
    assert r_root.status_code == 200
    assert r_root.json() == {
        "service": "Sankofa Study API",
        "status": "ok",
        "docs": "/docs",
    }

    origins_star, regex_star = parse_cors_origins("*")
    assert origins_star == ["*"]
    assert regex_star is None

    origins_list, regex_list = parse_cors_origins("http://localhost:5173,https://*.vercel.app")
    assert origins_list == ["http://localhost:5173"]
    assert regex_list is not None
    assert "vercel" in regex_list


# 17. Endpoint anti-veille GET /ping ultra-léger
def test_17_ping_endpoint_returns_200_fast():
    r_ping = client.get("/ping")
    assert r_ping.status_code == 200
    payload = r_ping.json()
    assert payload["ok"] is True
    assert isinstance(payload["ts"], int)


# 18. Application RÉELLE des overrides Professeur (EDIT & INVALIDATE) sur GET /api/curriculum + Tuteur Socratique
def test_18_teacher_overrides_really_modify_and_block_curriculum():
    edited_statement = "Énoncé révisé par le professeur de 1ère D : calculez C(5,3) dans une urne."
    custom_note = "Bien rappeler que le tirage est simultané"
    r_edit = client.post(
        "/api/teacher/overrides",
        json={
            "entity_id": "EX_L2_03",
            "action": "EDIT",
            "content_fr": edited_statement,
            "teacher_note": custom_note,
            "lamport_ts": 50,
        },
    )
    assert r_edit.status_code == 200

    r_block = client.post(
        "/api/teacher/overrides",
        json={
            "entity_id": "CAPSULE_L2_V2",
            "action": "INVALIDATE",
            "content_fr": "",
            "teacher_note": "Révision en cours avant le devoir surveillé.",
            "lamport_ts": 51,
        },
    )
    assert r_block.status_code == 200

    cur = client.get("/api/curriculum").json()
    ex_l2_03 = next(ex for ex in cur["exercises"] if ex["id"] == "EX_L2_03")
    assert ex_l2_03["statement_fr"] == edited_statement
    assert ex_l2_03["validation_status"] == "EDITED_BY_TEACHER"
    assert ex_l2_03["teacher_note"] == custom_note
    assert ex_l2_03["is_blocked_by_teacher"] is False

    cap_l2_v2 = cur["motion_capsules"]["L2_V2"]
    assert cap_l2_v2["validation_status"] == "INVALIDATED_BY_TEACHER"
    assert cap_l2_v2["is_blocked_by_teacher"] is True
    assert "Révision en cours" in cap_l2_v2["block_reason"]

    # Vérifier que la consigne professeur est bien injectée dans la réponse du tuteur socratique
    r_att = client.post(
        "/api/tutor/submit-attempt",
        json={
            "student_id": "DEMO_STUDENT_001",
            "exercise_id": "EX_L2_03",
            "student_response": "60",
            "hint_level": 1,
        },
    )
    assert r_att.status_code == 200
    assert custom_note in r_att.json()["tutor_reply"]


# 19. Boucle temps réel GET /api/teacher/live-activity + résolution contestation + création élève anonymisé
def test_19_live_activity_contestation_resolution_and_student_creation():
    # 1. Créer un profil élève anonymisé
    r_new = client.post(
        "/api/teacher/students",
        json={"student_id": "ELEVE_CLASSE_1D_01", "classe": "1ère D", "zone": "rural"},
    )
    assert r_new.status_code == 200
    assert r_new.json()["student"]["student_id"] == "ELEVE_CLASSE_1D_01"

    # 2. Soumettre une tentative + une contestation pour cet élève
    r_try = client.post(
        "/api/tutor/submit-attempt",
        json={
            "student_id": "ELEVE_CLASSE_1D_01",
            "exercise_id": "EX_L2_03",
            "student_response": "60",
            "hint_level": 1,
        },
    )
    assert r_try.status_code == 200

    r_cont = client.post(
        "/api/tutor/contest",
        json={
            "student_id": "ELEVE_CLASSE_1D_01",
            "target_node_id": "L2_V3",
            "reason_fr": "Je maîtrise déjà les combinaisons, c'était une étourderie.",
        },
    )
    assert r_cont.status_code == 200
    contestation_id = r_cont.json()["contestation_id"]

    # 3. Vérifier l'apparition en direct dans /api/teacher/live-activity
    live = client.get("/api/teacher/live-activity").json()
    active_ids = [s["student_id"] for s in live["active_students"]]
    assert "DEMO_STUDENT_001" in active_ids
    assert "ELEVE_CLASSE_1D_01" in active_ids
    assert any(
        a["student_id"] == "ELEVE_CLASSE_1D_01" and a["exercise_id"] == "EX_L2_03"
        for a in live["recent_attempts"]
    )
    assert any(c["id"] == contestation_id for c in live["contestations"])

    # 4. Résoudre la contestation côté Professeur et vérifier côté Élève
    reply_text = "D'accord, continue sur L5_V1 mais vérifie bien si l'ordre compte."
    r_res = client.post(
        f"/api/teacher/contestations/{contestation_id}/resolve",
        json={"decision": "ACCEPTED", "teacher_reply_fr": reply_text},
    )
    assert r_res.status_code == 200
    assert r_res.json()["contestation"]["status"] == "ACCEPTED_BY_TEACHER"
    assert r_res.json()["contestation"]["teacher_reply_fr"] == reply_text

    profile = client.get("/api/student/ELEVE_CLASSE_1D_01/profile").json()
    resolved = next(c for c in profile["contestations"] if c["id"] == contestation_id)
    assert resolved["status"] == "ACCEPTED_BY_TEACHER"
    assert resolved["teacher_reply_fr"] == reply_text


# 20. Compatibilité des champs ASR (`normalized_text`) & OCR (`transcription_latex`) depuis Kaggle
def test_20_asr_ocr_kaggle_payload_normalization(monkeypatch):
    class _FakeResp:
        def __init__(self, payload: dict):
            self._payload = payload

        def raise_for_status(self) -> None:
            return None

        def json(self) -> dict:
            return dict(self._payload)

    class _FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url: str, **kwargs):
            if url.endswith("/v1/asr"):
                return _FakeResp({"raw_text": "combinaison de 3 parmi 5", "normalized_text": "C(5,3)"})
            if url.endswith("/v1/ocr"):
                return _FakeResp({"transcription_latex": "A_5^3 = 60", "student_sas_required": True})
            raise AssertionError(f"Unexpected URL: {url}")

    monkeypatch.setattr("app.llm_gateway.socratic_engine.httpx.Client", _FakeClient)
    prev_url = settings.kaggle_server_url
    prev_ks = settings.kill_switch_active
    try:
        settings.kaggle_server_url = "https://fake-kaggle.example"
        settings.kill_switch_active = False

        r_asr = client.post(
            "/api/multimodal/asr",
            files={"audio": ("note.webm", b"RIFF0000", "audio/webm")},
        )
        assert r_asr.status_code == 200
        assert r_asr.json()["status"] == "ok"
        assert r_asr.json()["normalized_text"] == "C(5,3)"
        assert r_asr.json()["text"] == "C(5,3)"

        r_ocr = client.post(
            "/api/multimodal/ocr",
            files={"image": ("cahier.jpg", b"\xff\xd8\xff", "image/jpeg")},
        )
        assert r_ocr.status_code == 200
        assert r_ocr.json()["status"] == "ok"
        assert r_ocr.json()["transcription_latex"] == "A_5^3 = 60"
        assert r_ocr.json()["text"] == "A_5^3 = 60"
    finally:
        settings.kaggle_server_url = prev_url
        settings.kill_switch_active = prev_ks


# 21. Protection optionnelle des routes Prof/Admin via TEACHER_API_KEY / X-Teacher-Key
def test_21_optional_teacher_api_key_guard():
    prev_teacher_key = settings.teacher_api_key
    try:
        settings.teacher_api_key = ""
        assert client.get("/api/teacher/class-overview").status_code == 200
        assert client.get("/api/admin/export?format=csv").status_code == 200

        settings.teacher_api_key = "demo-prof-secret"
        assert client.get("/api/teacher/class-overview").status_code == 401
        assert client.get("/api/admin/export?format=csv").status_code == 401
        assert (
            client.post("/api/admin/kill-switch", json={"enabled": True, "reason": "test"}).status_code
            == 401
        )
        assert (
            client.get(
                "/api/teacher/class-overview",
                headers={"X-Teacher-Key": "demo-prof-secret"},
            ).status_code
            == 200
        )
        assert (
            client.get(
                "/api/admin/export?format=csv",
                headers={"X-Teacher-Key": "demo-prof-secret"},
            ).status_code
            == 200
        )
    finally:
        settings.teacher_api_key = prev_teacher_key

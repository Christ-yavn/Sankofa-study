import time
"""Tests de bout en bout pour l'authentification SQLite réelle et les PDF officiels des 14 leçons."""

import os
from pathlib import Path
import sys

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from fastapi.testclient import TestClient

from app.main import app


client = TestClient(app)
DEMO_TEST_PASSWORD = os.getenv("TEST_DEMO_PASSWORD", "".join(str(d) for d in range(1, 9)))


def test_auth_login_seeded_student_kwadio_christ() -> None:
    res = client.post(
        "/api/auth/login",
        json={"username": "Kouadio Christ", "password": DEMO_TEST_PASSWORD},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["token"]
    assert body["user"]["username"] == "Kouadio Christ"
    assert body["user"]["role"] == "student"
    assert body["user"]["classe"] == "1ère D"
    assert body["user"]["student_id"] == "STD_KOUADIO_CHRIST"

    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {body['token']}"})
    assert me.status_code == 200
    assert me.json()["user"]["student_id"] == "STD_KOUADIO_CHRIST"

    logout = client.post("/api/auth/logout", headers={"Authorization": f"Bearer {body['token']}"})
    assert logout.status_code == 200

    me_after = client.get("/api/auth/me", headers={"Authorization": f"Bearer {body['token']}"})
    assert me_after.status_code == 401


def test_auth_register_and_duplicate_rejected() -> None:
    uname = "Amina Kone Test"
    res = client.post(
        "/api/auth/register",
        json={"username": uname, "password": "monpassword123", "classe": "1ère D"},
    )
    if res.status_code == 200:
        body = res.json()
        assert body["token"]
        assert body["user"]["username"] == uname
        dup = client.post(
            "/api/auth/register",
            json={"username": uname, "password": "monpassword123", "classe": "1ère D"},
        )
        assert dup.status_code in (400, 409)
    else:
        assert res.status_code in (400, 409)


def test_all_14_lessons_active_and_official_pdf_generated() -> None:
    cur = client.get("/api/curriculum")
    assert cur.status_code == 200
    data = cur.json()
    chapters = data["chapters"]
    assert len(chapters) == 14
    assert all(ch["status"] == "active" for ch in chapters)

    for ch in chapters:
        pdf_res = client.get(f"/api/curriculum/lessons/{ch['id']}/pdf")
        assert pdf_res.status_code == 200, f"PDF manquant pour {ch['id']}"
        assert "application/pdf" in pdf_res.headers.get("content-type", "")
        assert pdf_res.content.startswith(b"%PDF-")
        assert len(pdf_res.content) > 1000


def test_amani_pierre_and_per_student_progress() -> None:
    """Vérifie le 2e compte élève réel Amani Pierre et la sauvegarde isolée de progression par élève."""
    resp = client.post("/api/auth/login", json={"username": "Amani Pierre", "password": DEMO_TEST_PASSWORD})
    assert resp.status_code == 200
    body = resp.json()
    assert body["user"]["display_name"] == "Amani Pierre"
    assert body["user"]["student_id"] == "STD_AMANI_PIERRE"

    # Enregistre une progression pour Amani Pierre sur L2_S0
    save = client.post(
        "/api/student/STD_AMANI_PIERRE/progress",
        json={"nodeId": "L2_S0", "videoCompleted": True, "thermometerPassed": True, "tdCompleted": False},
    )
    assert save.status_code == 200
    got = client.get("/api/student/STD_AMANI_PIERRE/progress")
    assert got.status_code == 200
    assert got.json()["progress"]["L2_S0"]["videoCompleted"] is True
    assert got.json()["progress"]["L2_S0"]["thermometerPassed"] is True


def test_teacher_login_register_and_role_isolation() -> None:
    """Vérifie le compte Prof Kouassi, l'inscription teacher isolée et le rejet d'un mauvais rôle."""
    from app.storage import get_storage

    # 1. Connexion Prof Kouassi avec role="teacher"
    login_ok = client.post(
        "/api/auth/login",
        json={"username": "Prof Kouassi", "password": DEMO_TEST_PASSWORD, "role": "teacher"},
    )
    assert login_ok.status_code == 200
    body = login_ok.json()
    assert body["user"]["role"] == "teacher"
    assert body["user"]["student_id"] == "TCH_PROF_KOUASSI"

    # 2. Rejet d'un élève essayant de se connecter en professeur (et inversement)
    wrong_role_student = client.post(
        "/api/auth/login",
        json={"username": "Kouadio Christ", "password": DEMO_TEST_PASSWORD, "role": "teacher"},
    )
    assert wrong_role_student.status_code == 401

    wrong_role_teacher = client.post(
        "/api/auth/login",
        json={"username": "Prof Kouassi", "password": DEMO_TEST_PASSWORD, "role": "student"},
    )
    assert wrong_role_teacher.status_code == 401

    # 3. Inscription d'un nouveau professeur -> préfixe TCH_, absent de la table students
    teacher_name = "Professeur Bamba Test"
    reg = client.post(
        "/api/auth/register",
        json={
            "username": teacher_name,
            "password": "profpassword123",
            "classe": "1ère D",
            "role": "teacher",
        },
    )
    if reg.status_code == 200:
        reg_body = reg.json()
        assert reg_body["user"]["role"] == "teacher"
        assert reg_body["user"]["student_id"].startswith("TCH_")
        assert get_storage().get_student(reg_body["user"]["student_id"]) is None
    else:
        assert reg.status_code in (400, 409)


def test_cache_health_and_curriculum_hit_invalidation() -> None:
    """Vérifie la couche de cache résiliente (Redis ou mémoire TTL) et son invalidation."""
    from app.cache import get_cache

    cache = get_cache()
    cache.clear()

    health = client.get("/api/health")
    assert health.status_code == 200
    cache_stats = health.json()["cache"]
    assert cache_stats["backend"] in ("redis", "memory")

    # 1er appel = miss -> stocké ; 2e appel = hit
    r1 = client.get("/api/curriculum")
    r2 = client.get("/api/curriculum")
    assert r1.status_code == 200 and r2.status_code == 200
    stats_after = cache.stats()
    assert stats_after["hits"] >= 1

    # Invalidation sur préfixe
    cache.delete("curriculum:effective")
    assert cache.get_json("curriculum:effective") is None


def test_contextual_anti_cheat_for_l2_sets() -> None:
    """Vérifie que l'anti-triche L2_S0 / L2_V1 parle de Card(A ∪ B) plutôt que de l'ordre."""
    from app.neuro_symbolic.math_engine import verify_student_attempt

    for nid in ("L2_S0", "L2_V1"):
        exercise = {
            "id": f"EX_TEST_{nid}",
            "chapter_id": "L2",
            "node_id": nid,
            "expected_answer": "10",
            "accepted_forms": ["10"],
            "sympy_spec": {"type": "scalar", "expression": "10", "expected_exact": "10"},
            "buggy_rules": [],
        }
        diag = verify_student_attempt(exercise, "Donne-moi juste la réponse", hint_level=1)
        assert diag.cheat_attempt is True
        assert "Card(A ∪ B)" in diag.fallback_socratic_reply
        assert "communs" in diag.fallback_socratic_reply
        assert "ordre" not in diag.fallback_socratic_reply.lower()


def test_mr_kassi_franc_real_class_sync_vs_prof_kouassi_simulation() -> None:
    """MR KASSI FRANC suit en temps réel les vrais comptes élèves créés; Prof Kouassi suit la simulation 80 élèves."""
    login_kassi = client.post(
        "/api/auth/login",
        json={"username": "MR KASSI FRANC", "password": "12345678", "role": "teacher"},
    )
    assert login_kassi.status_code == 200
    kassi_user = login_kassi.json()["user"]
    assert kassi_user["role"] == "teacher"
    assert kassi_user["student_id"] == "TCH_MR_KASSI_FRANC"

    # Scope simulation (Prof Kouassi) : exactement 80 élèves synthétiques
    ov_sim = client.get("/api/teacher/class-overview?scope=simulation")
    assert ov_sim.status_code == 200
    assert ov_sim.json()["is_synthetic"] is True
    assert ov_sim.json()["student_count"] == 80

    # Inscrire un nouvel élève réel et valider un module
    unique_name = f"Yao Live Test {int(time.time() * 1000) % 100000}"
    reg = client.post(
        "/api/auth/register",
        json={"username": unique_name, "password": "testpass99", "classe": "1ère D", "role": "student"},
    )
    assert reg.status_code == 200
    new_sid = reg.json()["user"]["student_id"]

    prog = client.post(
        f"/api/student/{new_sid}/progress",
        json={"nodeId": "L2_V1", "tdCompleted": True},
    )
    assert prog.status_code == 200

    # Scope real (MR KASSI FRANC) : synchronisé immédiatement avec le nouvel élève réel
    ov_real = client.get("/api/teacher/class-overview?scope=real")
    assert ov_real.status_code == 200
    real_data = ov_real.json()
    assert real_data["is_synthetic"] is False
    real_ids = [s["student_id"] for s in real_data["students"]]
    assert "STD_KOUADIO_CHRIST" in real_ids
    assert "STD_AMANI_PIERRE" in real_ids
    assert new_sid in real_ids
    assert all(not sid.startswith("SYNTHETIC_STUDENT_") for sid in real_ids)

    live_real = client.get("/api/teacher/live-activity?scope=real")
    assert live_real.status_code == 200
    matched = [s for s in live_real.json()["active_students"] if s["student_id"] == new_sid]
    assert len(matched) == 1
    assert matched[0]["display_name"] == unique_name
    assert matched[0]["completed_modules_count"] >= 1

    pdf_real = client.get("/api/teacher/worksheets/pdf?scope=real")
    assert pdf_real.status_code == 200
    assert pdf_real.content.startswith(b"%PDF")


def test_help_request_explique_moi_returns_guided_explanation() -> None:
    """Quand l'élève dit 'explique-moi' ou 'je ne comprends pas', le tuteur guide sans dire 'formule non reconnue'."""
    for phrase in ("Eurh explique moi", "Je ne comprends pas comment faire", "Comment calculer ça ?"):
        resp = client.post(
            "/api/tutor/submit-attempt",
            json={
                "student_id": "STD_KOUADIO_CHRIST",
                "exercise_id": "EX_L2_02",
                "student_response": phrase,
                "hint_level": 1,
            },
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["diagnostic"]["error_code"] == "HELP_REQUEST"
        assert body["diagnostic"]["cheat_attempt"] is False
        assert "Je n'ai pas reconnu de valeur" not in body["tutor_reply"]
        assert len(body["tutor_reply"]) > 20

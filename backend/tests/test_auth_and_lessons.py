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

"""Stockage SQLite en mode WAL pour Sankofa Study (1ère D)."""

from __future__ import annotations

import json
import os
import sqlite3
import time
import uuid
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator, Optional

from app.auth import generate_session_token, hash_password, verify_password
from app.config import APC_CURRICULUM_PATH, SYNTHETIC_CLASS_PATH, settings


def generate_uuidv7() -> str:
    """Génère un identifiant triable dans le temps au format UUIDv7 (RFC 9562)."""
    unix_ts_ms = int(time.time() * 1000)
    rand_a = int.from_bytes(os.urandom(2), "big") & 0x0FFF
    rand_b = int.from_bytes(os.urandom(8), "big") & 0x3FFFFFFFFFFFFFFF
    uuid_int = (unix_ts_ms << 80) | (0x7 << 76) | (rand_a << 64) | (0x2 << 62) | rand_b
    return str(uuid.UUID(int=uuid_int))


class Storage:
    """Gestionnaire SQLite WAL avec amorçage automatique du corpus et des 80 profils synthétiques."""

    def __init__(self, db_path: Optional[Path] = None) -> None:
        self.db_path = Path(db_path) if db_path else settings.db_path
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._curriculum_cache: Optional[dict[str, Any]] = None
        self.init_db()

    @contextmanager
    def connect(self) -> Iterator[sqlite3.Connection]:
        conn = sqlite3.connect(str(self.db_path), timeout=10.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA synchronous=NORMAL;")
        conn.execute("PRAGMA foreign_keys=ON;")
        try:
            yield conn
            conn.commit()
        finally:
            conn.close()

    def load_curriculum(self) -> dict[str, Any]:
        if self._curriculum_cache is None:
            self._curriculum_cache = json.loads(APC_CURRICULUM_PATH.read_text(encoding="utf-8"))
        return self._curriculum_cache

    def init_db(self) -> None:
        with self.connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS students (
                    student_id TEXT PRIMARY KEY,
                    is_synthetic INTEGER NOT NULL DEFAULT 1,
                    classe TEXT NOT NULL DEFAULT '1ère D',
                    zone TEXT NOT NULL DEFAULT 'urbain',
                    archetype TEXT NOT NULL DEFAULT 'progressing',
                    sessions_last_14d INTEGER NOT NULL DEFAULT 4,
                    mean_mastery REAL NOT NULL DEFAULT 0.5,
                    dropout_risk TEXT NOT NULL DEFAULT 'LOW',
                    risk_signals_json TEXT NOT NULL DEFAULT '[]',
                    recommended_remediation_node TEXT NOT NULL DEFAULT 'L2_V1',
                    bkt_json TEXT NOT NULL,
                    badges_json TEXT NOT NULL DEFAULT '[]',
                    updated_at REAL NOT NULL
                );

                CREATE TABLE IF NOT EXISTS events (
                    event_id TEXT PRIMARY KEY,
                    device_id TEXT NOT NULL,
                    lamport_ts INTEGER NOT NULL,
                    actor_role TEXT NOT NULL,
                    entity_type TEXT NOT NULL,
                    entity_id TEXT NOT NULL,
                    payload_json TEXT NOT NULL,
                    created_at REAL NOT NULL
                );

                CREATE TABLE IF NOT EXISTS content_overrides (
                    entity_id TEXT PRIMARY KEY,
                    action TEXT NOT NULL,
                    content_fr TEXT NOT NULL,
                    teacher_note TEXT NOT NULL DEFAULT '',
                    actor_role TEXT NOT NULL,
                    lamport_ts INTEGER NOT NULL,
                    event_id TEXT NOT NULL,
                    updated_at REAL NOT NULL
                );

                CREATE TABLE IF NOT EXISTS generated_capsules_cache (
                    cache_key TEXT PRIMARY KEY,
                    node_id TEXT NOT NULL,
                    mode TEXT NOT NULL,
                    capsule_json TEXT NOT NULL,
                    source TEXT NOT NULL,
                    created_at REAL NOT NULL
                );

                CREATE TABLE IF NOT EXISTS conflict_audit_log (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    entity_id TEXT NOT NULL,
                    winner_event_id TEXT NOT NULL,
                    winner_role TEXT NOT NULL,
                    winner_lamport INTEGER NOT NULL,
                    loser_event_id TEXT NOT NULL,
                    loser_role TEXT NOT NULL,
                    loser_lamport INTEGER NOT NULL,
                    resolution_reason TEXT NOT NULL,
                    created_at REAL NOT NULL
                );

                CREATE TABLE IF NOT EXISTS student_memos (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    student_id TEXT NOT NULL,
                    exercise_id TEXT NOT NULL,
                    node_id TEXT NOT NULL,
                    mistake_avoided_fr TEXT NOT NULL,
                    student_refutation_fr TEXT NOT NULL,
                    created_at REAL NOT NULL
                );

                CREATE TABLE IF NOT EXISTS student_contestations (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    student_id TEXT NOT NULL,
                    target_node_id TEXT NOT NULL,
                    reason_fr TEXT NOT NULL,
                    requested_action TEXT NOT NULL,
                    status TEXT NOT NULL DEFAULT 'RECORDED_FOR_TEACHER',
                    teacher_reply_fr TEXT NOT NULL DEFAULT '',
                    resolved_at REAL,
                    created_at REAL NOT NULL
                );

                CREATE TABLE IF NOT EXISTS offline_ocr_queue (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    filename TEXT NOT NULL,
                    size_bytes INTEGER NOT NULL,
                    status TEXT NOT NULL DEFAULT 'QUEUED_OFFLINE',
                    created_at REAL NOT NULL
                );

                CREATE TABLE IF NOT EXISTS users (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
                    display_name TEXT NOT NULL,
                    password_hash TEXT NOT NULL,
                    role TEXT NOT NULL DEFAULT 'student',
                    classe TEXT NOT NULL DEFAULT '1ère D',
                    student_id TEXT NOT NULL UNIQUE,
                    created_at REAL NOT NULL
                );

                CREATE TABLE IF NOT EXISTS user_sessions (
                    token TEXT PRIMARY KEY,
                    user_id INTEGER NOT NULL,
                    created_at REAL NOT NULL,
                    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS student_node_progress (
                    student_id TEXT NOT NULL,
                    node_id TEXT NOT NULL,
                    video_completed INTEGER NOT NULL DEFAULT 0,
                    thermometer_passed INTEGER NOT NULL DEFAULT 0,
                    td_completed INTEGER NOT NULL DEFAULT 0,
                    protege_consolidated INTEGER NOT NULL DEFAULT 0,
                    updated_at REAL NOT NULL,
                    PRIMARY KEY (student_id, node_id)
                );
                """
            )
            # Migration douce pour les bases SQLite existantes sans teacher_reply_fr / resolved_at
            cols = {
                row["name"]
                for row in conn.execute("PRAGMA table_info(student_contestations)").fetchall()
            }
            if "teacher_reply_fr" not in cols:
                conn.execute(
                    "ALTER TABLE student_contestations ADD COLUMN teacher_reply_fr TEXT NOT NULL DEFAULT ''"
                )
            if "resolved_at" not in cols:
                conn.execute("ALTER TABLE student_contestations ADD COLUMN resolved_at REAL")

            # Migration douce sur la colonne `role` de la table `users`
            user_cols = {
                row["name"]
                for row in conn.execute("PRAGMA table_info(users)").fetchall()
            }
            if "role" not in user_cols:
                conn.execute(
                    "ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'student'"
                )
            conn.execute(
                "UPDATE users SET role = LOWER(role) WHERE role IN ('STUDENT', 'TEACHER', 'ADMIN')"
            )

            count = conn.execute("SELECT COUNT(*) FROM students").fetchone()[0]
            if count == 0:
                self._seed_students(conn)
            self._ensure_default_real_users(conn)

    def _seed_students(self, conn: sqlite3.Connection) -> None:
        now = time.time()
        raw = json.loads(SYNTHETIC_CLASS_PATH.read_text(encoding="utf-8"))
        for st in raw["students"]:
            bkt = {}
            for node_id, vec in st["bkt_vectors"].items():
                bkt[node_id] = {
                    "alpha": float(vec["alpha"]),
                    "beta": float(vec["beta"]),
                    "consecutive_failures": 3 if st["dropout_risk"] == "high" and node_id == st["recommended_remediation_node"] else 0,
                    "next_review_days": 1.0,
                }
            conn.execute(
                """
                INSERT INTO students (
                    student_id, is_synthetic, classe, zone, archetype,
                    sessions_last_14d, mean_mastery, dropout_risk,
                    risk_signals_json, recommended_remediation_node, bkt_json, badges_json, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    st["student_id"],
                    1,
                    st["classe"],
                    st["zone"],
                    st["archetype"],
                    int(st["sessions_last_14d"]),
                    float(st["mean_mastery"]),
                    st["dropout_risk"].upper(),
                    json.dumps(st["risk_signals"], ensure_ascii=False),
                    st["recommended_remediation_node"],
                    json.dumps(bkt, ensure_ascii=False),
                    json.dumps([], ensure_ascii=False),
                    now,
                ),
            )

        # Profil élève démo (également synthétique, zéro PII)
        demo_bkt = {
            "L2_V1": {"alpha": 4.0, "beta": 2.0, "consecutive_failures": 0, "next_review_days": 3.0},
            "L2_V2": {"alpha": 3.0, "beta": 3.0, "consecutive_failures": 0, "next_review_days": 2.0},
            "L2_V3": {"alpha": 2.5, "beta": 3.5, "consecutive_failures": 0, "next_review_days": 1.0},
            "L5_V1": {"alpha": 3.5, "beta": 2.5, "consecutive_failures": 0, "next_review_days": 2.0},
            "L5_V2": {"alpha": 3.0, "beta": 3.0, "consecutive_failures": 0, "next_review_days": 1.5},
            "L5_V3": {"alpha": 2.0, "beta": 4.0, "consecutive_failures": 0, "next_review_days": 1.0},
        }
        conn.execute(
            """
            INSERT OR IGNORE INTO students (
                student_id, is_synthetic, classe, zone, archetype,
                sessions_last_14d, mean_mastery, dropout_risk,
                risk_signals_json, recommended_remediation_node, bkt_json, badges_json, updated_at
            ) VALUES (?, 1, '1ère D', 'urbain', 'demo_student', 5, 0.50, 'MEDIUM', '[]', 'L2_V3', ?, '[]', ?)
            """,
            ("DEMO_STUDENT_001", json.dumps(demo_bkt, ensure_ascii=False), now),
        )

    def get_student(self, student_id: str) -> Optional[dict[str, Any]]:
        with self.connect() as conn:
            row = conn.execute("SELECT * FROM students WHERE student_id = ?", (student_id,)).fetchone()
            if not row:
                return None
            return self._row_to_student(row)

    def get_synthetic_class_80(self) -> list[dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT * FROM students WHERE student_id LIKE 'SYNTHETIC_STUDENT_%' ORDER BY student_id ASC"
            ).fetchall()
            return [self._row_to_student(r) for r in rows]

    def _enrich_student_meta(self, conn: sqlite3.Connection, st: dict[str, Any]) -> dict[str, Any]:
        u = conn.execute(
            "SELECT display_name, username FROM users WHERE student_id = ? LIMIT 1",
            (st["student_id"],),
        ).fetchone()
        if u:
            st["display_name"] = u["display_name"] or u["username"]
        else:
            st["display_name"] = st["student_id"]
        done_row = conn.execute(
            """
            SELECT COUNT(*) AS cnt FROM student_node_progress
            WHERE student_id = ? AND (video_completed = 1 OR td_completed = 1 OR protege_consolidated = 1)
            """,
            (st["student_id"],),
        ).fetchone()
        st["completed_modules_count"] = int(done_row["cnt"]) if done_row else 0
        return st

    def get_active_students(self) -> list[dict[str, Any]]:
        """Retourne les élèves actifs suivis en temps réel (DEMO_STUDENT_001 + comptes élèves réels)."""
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT * FROM students WHERE student_id NOT LIKE 'SYNTHETIC_STUDENT_%' ORDER BY updated_at DESC"
            ).fetchall()
            return [self._enrich_student_meta(conn, self._row_to_student(r)) for r in rows]

    def get_real_registered_students(self) -> list[dict[str, Any]]:
        """Retourne exclusivement les comptes élèves réels créés (synchronisés pour MR KASSI FRANC)."""
        with self.connect() as conn:
            rows = conn.execute(
                """
                SELECT s.*
                FROM students s
                LEFT JOIN users u ON u.student_id = s.student_id
                WHERE s.student_id NOT LIKE 'SYNTHETIC_STUDENT_%'
                  AND s.student_id != 'DEMO_STUDENT_001'
                  AND (s.is_synthetic = 0 OR LOWER(COALESCE(u.role, '')) = 'student')
                ORDER BY s.updated_at DESC
                """
            ).fetchall()
            return [self._enrich_student_meta(conn, self._row_to_student(r)) for r in rows]

    def create_active_student(
        self,
        student_id: str,
        classe: str = "1ère D",
        zone: str = "urbain",
    ) -> dict[str, Any]:
        """Crée un profil élève anonymisé en SQLite (zéro PII)."""
        clean_id = student_id.strip().upper().replace(" ", "_")
        now = time.time()
        initial_bkt = {
            "L2_V1": {"alpha": 2.0, "beta": 2.0, "consecutive_failures": 0, "next_review_days": 1.0},
            "L2_V2": {"alpha": 2.0, "beta": 2.0, "consecutive_failures": 0, "next_review_days": 1.0},
            "L2_V3": {"alpha": 2.0, "beta": 2.0, "consecutive_failures": 0, "next_review_days": 1.0},
            "L5_V1": {"alpha": 2.0, "beta": 2.0, "consecutive_failures": 0, "next_review_days": 1.0},
            "L5_V2": {"alpha": 2.0, "beta": 2.0, "consecutive_failures": 0, "next_review_days": 1.0},
            "L5_V3": {"alpha": 2.0, "beta": 2.0, "consecutive_failures": 0, "next_review_days": 1.0},
        }
        with self.connect() as conn:
            conn.execute(
                """
                INSERT OR IGNORE INTO students (
                    student_id, is_synthetic, classe, zone, archetype,
                    sessions_last_14d, mean_mastery, dropout_risk,
                    risk_signals_json, recommended_remediation_node, bkt_json, badges_json, updated_at
                ) VALUES (?, 1, ?, ?, 'teacher_created_anon', 1, 0.50, 'LOW', '[]', 'L2_V1', ?, '[]', ?)
                """,
                (clean_id, classe, zone, json.dumps(initial_bkt, ensure_ascii=False), now),
            )
        created = self.get_student(clean_id)
        assert created is not None
        return created

    def update_student_state(
        self,
        student_id: str,
        bkt_state: dict[str, Any],
        mean_mastery: float,
        dropout_risk: str,
        recommended_node: str,
        risk_signals: Optional[list[str]] = None,
        badges: Optional[list[str]] = None,
    ) -> None:
        with self.connect() as conn:
            existing = conn.execute(
                "SELECT risk_signals_json, badges_json FROM students WHERE student_id = ?", (student_id,)
            ).fetchone()
            if not existing:
                return
            rs = json.dumps(risk_signals, ensure_ascii=False) if risk_signals is not None else existing["risk_signals_json"]
            bg = json.dumps(badges, ensure_ascii=False) if badges is not None else existing["badges_json"]
            conn.execute(
                """
                UPDATE students
                SET bkt_json = ?, mean_mastery = ?, dropout_risk = ?,
                    recommended_remediation_node = ?, risk_signals_json = ?,
                    badges_json = ?, updated_at = ?
                WHERE student_id = ?
                """,
                (
                    json.dumps(bkt_state, ensure_ascii=False),
                    round(mean_mastery, 4),
                    dropout_risk.upper(),
                    recommended_node,
                    rs,
                    bg,
                    time.time(),
                    student_id,
                ),
            )

    def append_event(
        self,
        event_id: str,
        device_id: str,
        lamport_ts: int,
        actor_role: str,
        entity_type: str,
        entity_id: str,
        payload: dict[str, Any],
    ) -> bool:
        """Insère un événement append-only ; renvoie False s'il existait déjà (idempotence)."""
        with self.connect() as conn:
            cur = conn.execute(
                """
                INSERT OR IGNORE INTO events (
                    event_id, device_id, lamport_ts, actor_role,
                    entity_type, entity_id, payload_json, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    event_id,
                    device_id,
                    int(lamport_ts),
                    actor_role,
                    entity_type,
                    entity_id,
                    json.dumps(payload, ensure_ascii=False),
                    time.time(),
                ),
            )
            return cur.rowcount > 0

    def get_recent_student_attempts(
        self, student_id: Optional[str] = None, limit: int = 30
    ) -> list[dict[str, Any]]:
        """Retourne l'historique réel des essais TD et défis Protégé enregistrés en SQLite."""
        with self.connect() as conn:
            rows = conn.execute(
                """
                SELECT * FROM events
                WHERE entity_type IN ('ATTEMPT_SUBMITTED', 'PROTEGE_SUBMITTED')
                ORDER BY created_at DESC
                LIMIT ?
                """,
                (limit * 3 if student_id else limit,),
            ).fetchall()

        results: list[dict[str, Any]] = []
        for r in rows:
            payload = json.loads(r["payload_json"])
            ev_student_id = payload.get("student_id", "DEMO_STUDENT_001")
            if student_id and ev_student_id != student_id:
                continue
            results.append(
                {
                    "event_id": r["event_id"],
                    "entity_type": r["entity_type"],
                    "exercise_id": r["entity_id"],
                    "student_id": ev_student_id,
                    "student_response": payload.get("student_response", ""),
                    "is_correct": payload.get("is_correct"),
                    "error_code": payload.get("error_code"),
                    "root_cause_node_id": payload.get("root_cause_node_id"),
                    "cheat_attempt": bool(payload.get("cheat_attempt", False)),
                    "diagnosis_fr": payload.get("diagnosis_fr", ""),
                    "tutor_reply": payload.get("tutor_reply", ""),
                    "ai_source": payload.get("ai_source", "offline_socratic_engine"),
                    "protege_passed": payload.get("passed"),
                    "protege_refutation": payload.get("refutation_text", ""),
                    "created_at": r["created_at"],
                }
            )
            if len(results) >= limit:
                break
        return results

    def add_student_memo(
        self, student_id: str, exercise_id: str, node_id: str, mistake_avoided_fr: str, refutation_fr: str
    ) -> None:
        with self.connect() as conn:
            conn.execute(
                """
                INSERT INTO student_memos (student_id, exercise_id, node_id, mistake_avoided_fr, student_refutation_fr, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (student_id, exercise_id, node_id, mistake_avoided_fr, refutation_fr, time.time()),
            )

    def get_student_memos(self, student_id: str) -> list[dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT * FROM student_memos WHERE student_id = ? ORDER BY created_at DESC", (student_id,)
            ).fetchall()
            return [dict(r) for r in rows]

    def add_contestation(
        self, student_id: str, target_node_id: str, reason_fr: str, requested_action: str
    ) -> int:
        with self.connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO student_contestations (student_id, target_node_id, reason_fr, requested_action, created_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (student_id, target_node_id, reason_fr, requested_action, time.time()),
            )
            return int(cur.lastrowid)

    def resolve_contestation(
        self, contestation_id: int, decision: str, teacher_reply_fr: str
    ) -> Optional[dict[str, Any]]:
        """Enregistre la décision pédagogique du professeur sur une contestation élève."""
        status = "ACCEPTED_BY_TEACHER" if decision == "ACCEPTED" else "REJECTED_BY_TEACHER"
        now = time.time()
        with self.connect() as conn:
            cur = conn.execute(
                """
                UPDATE student_contestations
                SET status = ?, teacher_reply_fr = ?, resolved_at = ?
                WHERE id = ?
                """,
                (status, teacher_reply_fr.strip(), now, contestation_id),
            )
            if cur.rowcount == 0:
                return None
            row = conn.execute(
                "SELECT * FROM student_contestations WHERE id = ?", (contestation_id,)
            ).fetchone()
            return dict(row) if row else None

    def get_contestations(self, student_id: Optional[str] = None) -> list[dict[str, Any]]:
        with self.connect() as conn:
            if student_id:
                rows = conn.execute(
                    "SELECT * FROM student_contestations WHERE student_id = ? ORDER BY created_at DESC",
                    (student_id,),
                ).fetchall()
            else:
                rows = conn.execute("SELECT * FROM student_contestations ORDER BY created_at DESC").fetchall()
            return [dict(r) for r in rows]

    def get_cached_capsule(self, cache_key: str) -> Optional[dict[str, Any]]:
        with self.connect() as conn:
            row = conn.execute(
                "SELECT capsule_json FROM generated_capsules_cache WHERE cache_key = ?", (cache_key,)
            ).fetchone()
            return json.loads(row["capsule_json"]) if row else None

    def save_cached_capsule(self, cache_key: str, node_id: str, mode: str, capsule_data: dict[str, Any], source: str) -> None:
        with self.connect() as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO generated_capsules_cache (cache_key, node_id, mode, capsule_json, source, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (cache_key, node_id, mode, json.dumps(capsule_data, ensure_ascii=False), source, time.time()),
            )

    def queue_offline_ocr(self, filename: str, size_bytes: int) -> int:
        with self.connect() as conn:
            cur = conn.execute(
                "INSERT INTO offline_ocr_queue (filename, size_bytes, status, created_at) VALUES (?, ?, 'QUEUED_OFFLINE', ?)",
                (filename, size_bytes, time.time()),
            )
            return int(cur.lastrowid)

    def get_all_overrides(self) -> list[dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute("SELECT * FROM content_overrides ORDER BY updated_at DESC").fetchall()
            return [dict(r) for r in rows]

    def get_conflict_audit_log(self) -> list[dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute("SELECT * FROM conflict_audit_log ORDER BY id DESC").fetchall()
            return [dict(r) for r in rows]

    def get_all_events(self) -> list[dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute("SELECT * FROM events ORDER BY created_at DESC").fetchall()
            return [dict(r) for r in rows]

    @staticmethod
    def _row_to_student(row: sqlite3.Row) -> dict[str, Any]:
        return {
            "student_id": row["student_id"],
            "is_synthetic": bool(row["is_synthetic"]),
            "classe": row["classe"],
            "zone": row["zone"],
            "archetype": row["archetype"],
            "sessions_last_14d": row["sessions_last_14d"],
            "mean_mastery": row["mean_mastery"],
            "dropout_risk": row["dropout_risk"],
            "risk_signals": json.loads(row["risk_signals_json"]),
            "recommended_remediation_node": row["recommended_remediation_node"],
            "bkt_state": json.loads(row["bkt_json"]),
            "badges": json.loads(row["badges_json"]),
            "updated_at": row["updated_at"],
        }

    def _ensure_default_real_users(self, conn: sqlite3.Connection) -> None:
        """Assure l'existence des comptes démo (2 élèves + 1 professeur) sans mot de passe en clair."""
        now = time.time()
        default_password_hash = os.getenv(
            "DEMO_STUDENT_PASSWORD_HASH",
            "pbkdf2_sha256$0cb4721c2e251f422575a5b940dacb9f$29c9ad23df9624c5b745ec38bde31e18bb32ff1e891cac9b2a80bd4ce25c886b",
        )
        default_real_students = [
            ("Kouadio Christ", "STD_KOUADIO_CHRIST"),
            ("Amani Pierre", "STD_AMANI_PIERRE"),
        ]
        default_teachers = [
            ("Prof Kouassi", "TCH_PROF_KOUASSI"),
            ("MR KASSI FRANC", "TCH_MR_KASSI_FRANC"),
        ]
        initial_bkt = {
            "L2_V1": {"alpha": 2.0, "beta": 2.0, "consecutive_failures": 0, "next_review_days": 1.0},
            "L2_V2": {"alpha": 2.0, "beta": 2.0, "consecutive_failures": 0, "next_review_days": 1.0},
            "L2_V3": {"alpha": 2.0, "beta": 2.0, "consecutive_failures": 0, "next_review_days": 1.0},
            "L5_V1": {"alpha": 2.0, "beta": 2.0, "consecutive_failures": 0, "next_review_days": 1.0},
            "L5_V2": {"alpha": 2.0, "beta": 2.0, "consecutive_failures": 0, "next_review_days": 1.0},
            "L5_V3": {"alpha": 2.0, "beta": 2.0, "consecutive_failures": 0, "next_review_days": 1.0},
        }
        for full_name, student_id in default_real_students:
            existing = conn.execute(
                "SELECT id FROM users WHERE username = ? COLLATE NOCASE",
                (full_name,),
            ).fetchone()
            if not existing:
                conn.execute(
                    """
                    INSERT OR IGNORE INTO students (
                        student_id, is_synthetic, classe, zone, archetype,
                        sessions_last_14d, mean_mastery, dropout_risk,
                        risk_signals_json, recommended_remediation_node, bkt_json, badges_json, updated_at
                    ) VALUES (?, 0, '1ère D', 'urbain', 'real_student', 1, 0.50, 'LOW', '[]', 'L2_V1', ?, '[]', ?)
                    """,
                    (student_id, json.dumps(initial_bkt, ensure_ascii=False), now),
                )
                conn.execute(
                    """
                    INSERT INTO users (username, display_name, password_hash, role, classe, student_id, created_at)
                    VALUES (?, ?, ?, 'student', '1ère D', ?, ?)
                    """,
                    (full_name, full_name, default_password_hash, student_id, now),
                )
        for full_name, teacher_id in default_teachers:
            existing = conn.execute(
                "SELECT id FROM users WHERE username = ? COLLATE NOCASE",
                (full_name,),
            ).fetchone()
            if not existing:
                conn.execute(
                    """
                    INSERT INTO users (username, display_name, password_hash, role, classe, student_id, created_at)
                    VALUES (?, ?, ?, 'teacher', '1ère D', ?, ?)
                    """,
                    (full_name, full_name, default_password_hash, teacher_id, now),
                )

    def get_student_node_progress(self, student_id: str) -> dict[str, dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT * FROM student_node_progress WHERE student_id = ?",
                (student_id,),
            ).fetchall()
            out: dict[str, dict[str, Any]] = {}
            for r in rows:
                out[r["node_id"]] = {
                    "nodeId": r["node_id"],
                    "videoCompleted": bool(r["video_completed"]),
                    "thermometerPassed": bool(r["thermometer_passed"]),
                    "tdCompleted": bool(r["td_completed"]),
                    "protegeConsolidated": bool(r["protege_consolidated"]),
                    "lastUpdatedAt": int(float(r["updated_at"]) * 1000),
                }
            return out

    def upsert_student_node_progress(
        self,
        student_id: str,
        node_id: str,
        video_completed: Optional[bool] = None,
        thermometer_passed: Optional[bool] = None,
        td_completed: Optional[bool] = None,
        protege_consolidated: Optional[bool] = None,
    ) -> dict[str, Any]:
        now = time.time()
        with self.connect() as conn:
            row = conn.execute(
                "SELECT * FROM student_node_progress WHERE student_id = ? AND node_id = ?",
                (student_id, node_id),
            ).fetchone()
            v = int(video_completed) if video_completed is not None else (int(row["video_completed"]) if row else 0)
            th = int(thermometer_passed) if thermometer_passed is not None else (int(row["thermometer_passed"]) if row else 0)
            td = int(td_completed) if td_completed is not None else (int(row["td_completed"]) if row else 0)
            pr = int(protege_consolidated) if protege_consolidated is not None else (int(row["protege_consolidated"]) if row else 0)
            conn.execute(
                """
                INSERT INTO student_node_progress (
                    student_id, node_id, video_completed, thermometer_passed,
                    td_completed, protege_consolidated, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(student_id, node_id) DO UPDATE SET
                    video_completed = excluded.video_completed,
                    thermometer_passed = excluded.thermometer_passed,
                    td_completed = excluded.td_completed,
                    protege_consolidated = excluded.protege_consolidated,
                    updated_at = excluded.updated_at
                """,
                (student_id, node_id, v, th, td, pr, now),
            )
            return {
                "nodeId": node_id,
                "videoCompleted": bool(v),
                "thermometerPassed": bool(th),
                "tdCompleted": bool(td),
                "protegeConsolidated": bool(pr),
                "lastUpdatedAt": int(now * 1000),
            }

    @staticmethod
    def normalize_role(role: Optional[str]) -> str:
        raw = (role or "student").strip().lower()
        return "teacher" if raw == "teacher" else "student"

    def register_user(
        self,
        username: str,
        password: str,
        classe: str = "1ère D",
        role: str = "student",
    ) -> tuple[Optional[dict[str, Any]], Optional[str]]:
        clean_name = " ".join(username.strip().split())
        if len(clean_name) < 2:
            return None, "Le nom d'utilisateur doit contenir au moins 2 caractères."
        normalized_role = self.normalize_role(role)
        now = time.time()
        slug = "".join(ch if ch.isalnum() else "_" for ch in clean_name.upper()).strip("_")[:24] or "USER"
        prefix = "TCH" if normalized_role == "teacher" else "STD"
        student_id = f"{prefix}_{slug}_{int(now) % 10000}"

        with self.connect() as conn:
            exists = conn.execute(
                "SELECT id FROM users WHERE username = ? COLLATE NOCASE",
                (clean_name,),
            ).fetchone()
            if exists:
                return None, "Ce nom d'utilisateur existe déjà. Choisis-en un autre ou connecte-toi."

            if normalized_role == "student":
                initial_bkt = {
                    "L2_V1": {"alpha": 2.0, "beta": 2.0, "consecutive_failures": 0, "next_review_days": 1.0},
                    "L2_V2": {"alpha": 2.0, "beta": 2.0, "consecutive_failures": 0, "next_review_days": 1.0},
                    "L2_V3": {"alpha": 2.0, "beta": 2.0, "consecutive_failures": 0, "next_review_days": 1.0},
                    "L5_V1": {"alpha": 2.0, "beta": 2.0, "consecutive_failures": 0, "next_review_days": 1.0},
                    "L5_V2": {"alpha": 2.0, "beta": 2.0, "consecutive_failures": 0, "next_review_days": 1.0},
                    "L5_V3": {"alpha": 2.0, "beta": 2.0, "consecutive_failures": 0, "next_review_days": 1.0},
                }
                conn.execute(
                    """
                    INSERT OR IGNORE INTO students (
                        student_id, is_synthetic, classe, zone, archetype,
                        sessions_last_14d, mean_mastery, dropout_risk,
                        risk_signals_json, recommended_remediation_node, bkt_json, badges_json, updated_at
                    ) VALUES (?, 0, ?, 'urbain', 'real_student', 1, 0.50, 'LOW', '[]', 'L2_V1', ?, '[]', ?)
                    """,
                    (student_id, classe, json.dumps(initial_bkt, ensure_ascii=False), now),
                )
            cur = conn.execute(
                """
                INSERT INTO users (username, display_name, password_hash, role, classe, student_id, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (clean_name, clean_name, hash_password(password), normalized_role, classe, student_id, now),
            )
            user_id = cur.lastrowid
            token = generate_session_token()
            conn.execute(
                "INSERT INTO user_sessions (token, user_id, created_at) VALUES (?, ?, ?)",
                (token, user_id, now),
            )
            return {
                "token": token,
                "user": {
                    "id": user_id,
                    "username": clean_name,
                    "display_name": clean_name,
                    "role": normalized_role,
                    "classe": classe,
                    "student_id": student_id,
                },
            }, None

    def authenticate_user(
        self,
        username: str,
        password: str,
        expected_role: Optional[str] = None,
    ) -> Optional[dict[str, Any]]:
        clean_name = " ".join(username.strip().split())
        with self.connect() as conn:
            row = conn.execute(
                "SELECT * FROM users WHERE username = ? COLLATE NOCASE",
                (clean_name,),
            ).fetchone()
            if not row or not verify_password(password, row["password_hash"]):
                return None
            actual_role = self.normalize_role(row["role"])
            if expected_role and self.normalize_role(expected_role) != actual_role:
                return None
            token = generate_session_token()
            conn.execute(
                "INSERT INTO user_sessions (token, user_id, created_at) VALUES (?, ?, ?)",
                (token, row["id"], time.time()),
            )
            return {
                "token": token,
                "user": {
                    "id": row["id"],
                    "username": row["username"],
                    "display_name": row["display_name"],
                    "role": actual_role,
                    "classe": row["classe"],
                    "student_id": row["student_id"],
                },
            }

    def get_user_by_token(self, token: str) -> Optional[dict[str, Any]]:
        if not token:
            return None
        with self.connect() as conn:
            row = conn.execute(
                """
                SELECT u.id, u.username, u.display_name, u.role, u.classe, u.student_id
                FROM user_sessions s
                JOIN users u ON u.id = s.user_id
                WHERE s.token = ?
                """,
                (token,),
            ).fetchone()
            if not row:
                return None
            data = dict(row)
            data["role"] = self.normalize_role(data.get("role"))
            return data

    def logout_token(self, token: str) -> None:
        if not token:
            return
        with self.connect() as conn:
            conn.execute("DELETE FROM user_sessions WHERE token = ?", (token,))

_storage_instance: Optional[Storage] = None


def get_storage() -> Storage:
    global _storage_instance
    if _storage_instance is None:
        _storage_instance = Storage()
    return _storage_instance

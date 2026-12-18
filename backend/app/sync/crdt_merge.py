"""Fusion CRDT sans conflit : G-Set commutatif pour tentatives + priorité hiérarchique TEACHER > STUDENT > AI_AUTO."""

from __future__ import annotations

import time
from typing import Any

from app.schemas import SyncEvent
from app.storage import Storage

ROLE_PRIORITY: dict[str, int] = {
    "TEACHER": 3,
    "STUDENT": 2,
    "AI_AUTO": 1,
}


def merge_crdt_events(storage: Storage, events: list[SyncEvent]) -> dict[str, Any]:
    """
    Fusionne un lot d'événements CRDT avec :
    - Idempotence stricte par `event_id` (UUIDv7)
    - Union G-Set commutative pour `ATTEMPT_SUBMITTED` et `THERMOMETER_CHECK`
    - Résolution déterministe pour `CONTENT_OVERRIDE` / `EXPLANATION_VALIDATION` :
      priorité stricte `TEACHER > STUDENT > AI_AUTO`, puis plus grande horloge de Lamport (`lamport_ts`),
      avec journalisation systématique dans `conflict_audit_log`.
    """
    accepted = 0
    duplicates_ignored = 0
    overrides_updated = 0
    conflicts_logged = 0

    for ev in events:
        inserted = storage.append_event(
            event_id=ev.event_id,
            device_id=ev.device_id,
            lamport_ts=ev.lamport_ts,
            actor_role=ev.actor_role,
            entity_type=ev.entity_type,
            entity_id=ev.entity_id,
            payload=ev.payload,
        )
        if not inserted:
            duplicates_ignored += 1
            continue

        accepted += 1

        if ev.entity_type in ("CONTENT_OVERRIDE", "EXPLANATION_VALIDATION"):
            updated, conflict = _resolve_override_conflict(storage, ev)
            if updated:
                overrides_updated += 1
            if conflict:
                conflicts_logged += 1

    return {
        "received": len(events),
        "accepted": accepted,
        "duplicates_ignored": duplicates_ignored,
        "overrides_updated": overrides_updated,
        "conflicts_logged": conflicts_logged,
        "policy": "G-Set (attempts) + Strict Hierarchy (TEACHER > STUDENT > AI_AUTO, then max lamport_ts)",
    }


def _resolve_override_conflict(storage: Storage, ev: SyncEvent) -> tuple[bool, bool]:
    """Résout un conflit éventuel sur `content_overrides` et retourne `(was_applied, conflict_occurred)`."""
    now = time.time()
    action = str(ev.payload.get("action", "VALIDATE"))
    content_fr = str(ev.payload.get("content_fr", ""))
    teacher_note = str(ev.payload.get("teacher_note", ""))

    with storage.connect() as conn:
        existing = conn.execute(
            "SELECT * FROM content_overrides WHERE entity_id = ?", (ev.entity_id,)
        ).fetchone()

        if existing is None:
            conn.execute(
                """
                INSERT INTO content_overrides (
                    entity_id, action, content_fr, teacher_note,
                    actor_role, lamport_ts, event_id, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    ev.entity_id,
                    action,
                    content_fr,
                    teacher_note,
                    ev.actor_role,
                    ev.lamport_ts,
                    ev.event_id,
                    now,
                ),
            )
            return True, False

        existing_prio = ROLE_PRIORITY.get(existing["actor_role"], 0)
        incoming_prio = ROLE_PRIORITY.get(ev.actor_role, 0)

        incoming_wins = (incoming_prio > existing_prio) or (
            incoming_prio == existing_prio and ev.lamport_ts > int(existing["lamport_ts"])
        )

        if incoming_wins:
            reason = (
                f"ROLE_PRIORITY ({ev.actor_role} > {existing['actor_role']})"
                if incoming_prio > existing_prio
                else f"LAMPORT_CLOCK ({ev.lamport_ts} > {existing['lamport_ts']})"
            )
            conn.execute(
                """
                UPDATE content_overrides
                SET action = ?, content_fr = ?, teacher_note = ?,
                    actor_role = ?, lamport_ts = ?, event_id = ?, updated_at = ?
                WHERE entity_id = ?
                """,
                (action, content_fr, teacher_note, ev.actor_role, ev.lamport_ts, ev.event_id, now, ev.entity_id),
            )
            conn.execute(
                """
                INSERT INTO conflict_audit_log (
                    entity_id, winner_event_id, winner_role, winner_lamport,
                    loser_event_id, loser_role, loser_lamport, resolution_reason, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    ev.entity_id,
                    ev.event_id,
                    ev.actor_role,
                    ev.lamport_ts,
                    existing["event_id"],
                    existing["actor_role"],
                    int(existing["lamport_ts"]),
                    reason,
                    now,
                ),
            )
            return True, True

        # L'existant gagne -> journaliser le conflit rejeté
        reason = (
            f"ROLE_PRIORITY ({existing['actor_role']} > {ev.actor_role})"
            if existing_prio > incoming_prio
            else f"LAMPORT_CLOCK ({existing['lamport_ts']} >= {ev.lamport_ts})"
        )
        conn.execute(
            """
            INSERT INTO conflict_audit_log (
                entity_id, winner_event_id, winner_role, winner_lamport,
                loser_event_id, loser_role, loser_lamport, resolution_reason, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                ev.entity_id,
                existing["event_id"],
                existing["actor_role"],
                int(existing["lamport_ts"]),
                ev.event_id,
                ev.actor_role,
                ev.lamport_ts,
                reason,
                now,
            ),
        )
        return False, True

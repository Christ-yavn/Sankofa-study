"""Moteur cognitif Causal-BKT (loi Beta), backtracking causal, FIRe et détection de décrochage."""

from __future__ import annotations

import math
from typing import Any, Optional

from app.schemas import NodeMasteryState, Recommendation

OFFICIAL_SOURCE = "MENA Côte d'Ivoire / DPFC — Mon École à la Maison"

CAUSAL_PREREQS: dict[str, list[str]] = {
    "L2_V1": [],
    "L2_V2": ["L2_V1"],
    "L2_V3": ["L2_V1", "L2_V2"],
    "L5_V1": ["L2_V1", "L2_V2"],
    "L5_V2": ["L5_V1", "L2_V1"],
    "L5_V3": ["L5_V2", "L2_V3"],
}

NODE_LABELS_SIMPLE: dict[str, str] = {
    "L2_V1": "Ensembles, Réunion et Complémentaire",
    "L2_V2": "p-uplets, Arrangements et Permutations",
    "L2_V3": "Combinaisons et choix du bon tirage",
    "L5_V1": "Univers Ω et Événements",
    "L5_V2": "Calcul de Probabilité et Événement contraire",
    "L5_V3": "Équiprobabilité avec Combinaisons/Arrangements",
}


def compute_node_state(node_id: str, raw: dict[str, Any]) -> NodeMasteryState:
    """Calcule la moyenne Beta(alpha, beta) et l'intervalle de confiance à 95 % (±1.96σ borné dans [0, 1])."""
    alpha = max(0.5, float(raw.get("alpha", 2.0)))
    beta = max(0.5, float(raw.get("beta", 2.0)))
    total = alpha + beta
    mu = alpha / total
    variance = (alpha * beta) / ((total ** 2) * (total + 1.0))
    sigma = math.sqrt(max(0.0, variance))
    margin = 1.96 * sigma

    return NodeMasteryState(
        node_id=node_id,
        alpha=round(alpha, 3),
        beta=round(beta, 3),
        p_mastery=round(mu, 4),
        ci_low=round(max(0.0, mu - margin), 4),
        ci_high=round(min(1.0, mu + margin), 4),
        uncertainty=round(margin, 4),
        consecutive_failures=int(raw.get("consecutive_failures", 0)),
        next_review_days=round(float(raw.get("next_review_days", 1.0)), 2),
    )


def update_causal_bkt(
    bkt_state: dict[str, dict[str, Any]],
    attempted_node_id: str,
    is_correct: bool,
    root_cause_node_id: Optional[str] = None,
    cheat_attempt: bool = False,
) -> tuple[dict[str, dict[str, Any]], NodeMasteryState, str, Recommendation]:
    """
    Met à jour le vecteur Beta(alpha, beta) de l'élève :
    - Réussite : +1.0 sur alpha du nœud ciblé + crédit implicite FIRe (+0.35 sur prérequis directs)
      + allongement de l'intervalle de répétition espacée `next_review_days`.
    - Échec : si `root_cause_node_id` diffère de `attempted_node_id`, backtracking causal
      (pénalité principale +1.0 sur beta de `root_cause_node_id`, et pénalité minime +0.15 sur le nœud tenté).
    - Wheel-Spinning : >= 3 échecs consécutifs -> `dropout_risk = "HIGH"` + remédiation Façon 2.
    """
    state = {k: dict(v) for k, v in bkt_state.items()}
    default_bkt = {"alpha": 2.0, "beta": 2.0, "consecutive_failures": 0, "next_review_days": 1.0}
    for nid in CAUSAL_PREREQS:
        state.setdefault(nid, dict(default_bkt))
    state.setdefault(attempted_node_id, dict(default_bkt))
    if root_cause_node_id:
        state.setdefault(root_cause_node_id, dict(default_bkt))

    target_for_update = attempted_node_id
    backtracking_applied = False
    implicit_credited_nodes: list[str] = []

    if cheat_attempt:
        # Une tentative de contournement ne modifie pas la maîtrise mathématique mais garde l'état transparent
        updated_node = compute_node_state(attempted_node_id, state[attempted_node_id])
    elif is_correct:
        node = state[attempted_node_id]
        node["alpha"] = round(float(node["alpha"]) + 1.0, 3)
        node["consecutive_failures"] = 0
        # Courbe de rétention FIRe (répétition espacée)
        prev_days = float(node.get("next_review_days", 1.0))
        node["next_review_days"] = round(min(30.0, max(1.0, prev_days * 1.8 + 0.5)), 2)

        # Crédit implicite FIRe sur les prérequis directs
        for prereq in CAUSAL_PREREQS.get(attempted_node_id, []):
            p_node = state[prereq]
            p_node["alpha"] = round(float(p_node["alpha"]) + 0.35, 3)
            p_node["next_review_days"] = round(min(30.0, float(p_node.get("next_review_days", 1.0)) * 1.25), 2)
            implicit_credited_nodes.append(prereq)

        updated_node = compute_node_state(attempted_node_id, node)
    else:
        if root_cause_node_id and root_cause_node_id in state and root_cause_node_id != attempted_node_id:
            # Backtracking causal : pénalise prioritairement le prérequis fautif
            backtracking_applied = True
            target_for_update = root_cause_node_id
            rc_node = state[root_cause_node_id]
            rc_node["beta"] = round(float(rc_node["beta"]) + 1.0, 3)
            rc_node["consecutive_failures"] = int(rc_node.get("consecutive_failures", 0)) + 1
            rc_node["next_review_days"] = 1.0

            # Pénalité légère sur le nœud tenté (on ne pénalise pas injustement l'équiprobabilité)
            att_node = state[attempted_node_id]
            att_node["beta"] = round(float(att_node["beta"]) + 0.15, 3)
            att_node["consecutive_failures"] = int(att_node.get("consecutive_failures", 0)) + 1
            updated_node = compute_node_state(root_cause_node_id, rc_node)
        else:
            node = state[attempted_node_id]
            node["beta"] = round(float(node["beta"]) + 1.0, 3)
            node["consecutive_failures"] = int(node.get("consecutive_failures", 0)) + 1
            node["next_review_days"] = 1.0
            updated_node = compute_node_state(attempted_node_id, node)

    # Évaluation globale du risque de décrochage (Wheel-Spinning)
    all_nodes = {nid: compute_node_state(nid, raw) for nid, raw in state.items()}
    max_consec = max(ns.consecutive_failures for ns in all_nodes.values())
    mean_mastery = sum(ns.p_mastery for ns in all_nodes.values()) / len(all_nodes)

    if max_consec >= 3 or mean_mastery < 0.35:
        dropout_risk = "HIGH"
    elif max_consec == 2 or mean_mastery < 0.55:
        dropout_risk = "MEDIUM"
    else:
        dropout_risk = "LOW"

    recommendation = build_recommendation(
        all_nodes=all_nodes,
        focus_node_id=target_for_update,
        is_correct=is_correct,
        backtracking_applied=backtracking_applied,
        implicit_credited_nodes=implicit_credited_nodes,
        dropout_risk=dropout_risk,
    )
    return state, updated_node, dropout_risk, recommendation


def build_recommendation(
    all_nodes: dict[str, NodeMasteryState],
    focus_node_id: str,
    is_correct: bool,
    backtracking_applied: bool,
    implicit_credited_nodes: list[str],
    dropout_risk: str,
) -> Recommendation:
    """Construit une recommandation explicable (version simple élève + version technique prof/jury)."""
    focus = all_nodes[focus_node_id]

    if dropout_risk == "HIGH" and focus.consecutive_failures >= 3:
        action = "remediate_way_2"
        target_id = focus_node_id
        reason_simple = (
            f"Ce point résiste un peu ({NODE_LABELS_SIMPLE.get(target_id, 'cette notion du programme')}). "
            "Essayons une explication différente avec un nouvel exemple de la vie courante !"
        )
    elif backtracking_applied:
        action = "remediate_way_2"
        target_id = focus_node_id
        reason_simple = (
            f"Ta logique sur l'exercice est bonne, mais un petit rappel sur « {NODE_LABELS_SIMPLE.get(target_id, 'cette notion du programme')} » "
            "va tout débloquer en 1 minute."
        )
    elif is_correct and focus.p_mastery >= 0.72:
        # Cherche le prochain nœud non encore maîtrisé
        next_candidates = [nid for nid, ns in all_nodes.items() if ns.p_mastery < 0.72]
        if next_candidates:
            target_id = next_candidates[0]
            action = "advance"
            reason_simple = (
                f"Super maîtrise ! Tu es prêt(e) à avancer vers « {NODE_LABELS_SIMPLE.get(target_id, 'cette notion du programme')} »."
            )
        else:
            target_id = focus_node_id
            action = "review_spaced"
            reason_simple = (
                f"Tous les notions clés sont solides ! Prochaine révision rapide conseillée dans "
                f"{int(round(focus.next_review_days))} jour(s)."
            )
    else:
        target_id = focus_node_id
        action = "continue"
        reason_simple = (
            f"Continue encore un exercice sur « {NODE_LABELS_SIMPLE.get(target_id, 'cette notion du programme')} » pour ancrer ce réflexe."
        )

    target_state = all_nodes[target_id]
    technical_explanation = {
        "target_node_id": target_id,
        "posterior_beta": {"alpha": target_state.alpha, "beta": target_state.beta},
        "mastery_estimate": target_state.p_mastery,
        "confidence_interval_95": [target_state.ci_low, target_state.ci_high],
        "uncertainty_margin": target_state.uncertainty,
        "consecutive_failures": target_state.consecutive_failures,
        "wheel_spinning_triggered": dropout_risk == "HIGH" and target_state.consecutive_failures >= 3,
        "causal_backtracking_applied": backtracking_applied,
        "implicit_credit_nodes": implicit_credited_nodes,
        "next_review_days": target_state.next_review_days,
        "official_source": OFFICIAL_SOURCE,
    }

    return Recommendation(
        target_node_id=target_id,
        action=action,
        reason_simple_fr=reason_simple,
        technical_explanation=technical_explanation,
    )

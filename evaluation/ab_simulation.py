"""Simulation A/B reproductible (seed=42, N=200 élèves synthétiques) — Sankofa Study 1ère D.

Compare :
- Groupe Contrôle (N=100) : parcours linéaire sans remédiation causale ni Effet Protégé.
- Groupe Traitement Sankofa (N=100) : Causal-BKT + remédiation prérequis + tuteur socratique + Effet Protégé.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
import numpy as np

NODES = ["L2_V1", "L2_V2", "L2_V3", "L5_V1", "L5_V2", "L5_V3"]
PREREQS = {
    "L2_V1": [],
    "L2_V2": ["L2_V1"],
    "L2_V3": ["L2_V1", "L2_V2"],
    "L5_V1": ["L2_V1", "L2_V2"],
    "L5_V2": ["L5_V1", "L2_V1"],
    "L5_V3": ["L5_V2", "L2_V3"],
}
SESSIONS = 12
N_PER_GROUP = 100


def _normal_two_tailed_p(z: float) -> float:
    return math.erfc(abs(z) / math.sqrt(2.0))


def welch_t_test(a: np.ndarray, b: np.ndarray) -> tuple[float, float, float]:
    """Calcule t de Welch, degrés de liberté Welch-Satterthwaite et p-value bilatérale."""
    n1, n2 = len(a), len(b)
    m1, m2 = float(np.mean(a)), float(np.mean(b))
    v1, v2 = float(np.var(a, ddof=1)), float(np.var(b, ddof=1))
    se = math.sqrt(v1 / n1 + v2 / n2)
    if se == 0:
        return 0.0, float(n1 + n2 - 2), 1.0
    t_stat = (m1 - m2) / se
    df = ((v1 / n1 + v2 / n2) ** 2) / (
        ((v1 / n1) ** 2) / (n1 - 1) + ((v2 / n2) ** 2) / (n2 - 1)
    )
    try:
        from scipy import stats  # type: ignore

        p_val = float(2.0 * stats.t.sf(abs(t_stat), df))
    except Exception:
        # Pour df > 150, l'approximation normale est précise à < 1e-4
        p_val = float(_normal_two_tailed_p(t_stat))
    return t_stat, df, p_val


def cohens_d(treat: np.ndarray, ctrl: np.ndarray) -> float:
    v1, v2 = float(np.var(treat, ddof=1)), float(np.var(ctrl, ddof=1))
    pooled_sd = math.sqrt(((len(treat) - 1) * v1 + (len(ctrl) - 1) * v2) / (len(treat) + len(ctrl) - 2))
    return (float(np.mean(treat)) - float(np.mean(ctrl))) / pooled_sd if pooled_sd > 0 else 0.0


def simulate_group(rng: np.random.Generator, is_treatment: bool) -> dict:
    """Simule N_PER_GROUP élèves synthétiques sur 12 séances."""
    session_means = np.zeros((N_PER_GROUP, SESSIONS + 1), dtype=float)
    wheel_spinning_flags = np.zeros(N_PER_GROUP, dtype=int)
    final_node_mastery = np.zeros((N_PER_GROUP, len(NODES)), dtype=float)

    for s_idx in range(N_PER_GROUP):
        aptitude = float(np.clip(rng.normal(0.50, 0.22), 0.12, 0.90))
        # Maîtrise initiale réaliste avec dispersion de classe de 80 élèves
        mastery = {
            nid: float(np.clip(rng.normal(0.33 - 0.02 * i + 0.55 * (aptitude - 0.5), 0.12), 0.08, 0.72))
            for i, nid in enumerate(NODES)
        }
        session_means[s_idx, 0] = float(np.mean(list(mastery.values())))
        consecutive_fails = 0
        had_wheel_spinning = False

        for sess in range(1, SESSIONS + 1):
            if is_treatment:
                # Sélection causale : cible le premier prérequis fragile (< 0.65), sinon le nœud le plus faible
                target = None
                for nid in NODES:
                    if mastery[nid] < 0.65:
                        weak_prereqs = [p for p in PREREQS[nid] if mastery[p] < 0.60]
                        target = weak_prereqs[0] if weak_prereqs else nid
                        break
                if target is None:
                    target = min(NODES, key=lambda n: mastery[n])
            else:
                # Parcours linéaire fixe (2 séances par nœud)
                target = NODES[min(len(NODES) - 1, (sess - 1) // 2)]

            prereq_vals = [mastery[p] for p in PREREQS[target]]
            prereq_factor = float(np.mean(prereq_vals)) if prereq_vals else 0.85
            p_success = float(np.clip(0.35 * mastery[target] + 0.45 * prereq_factor + 0.20 * aptitude, 0.08, 0.96))

            # Effet modéré et réaliste du guidage socratique + vidéos interactives (Façon 2)
            if is_treatment:
                p_success = min(0.95, p_success + 0.05)

            success = rng.random() < p_success
            session_noise = float(rng.normal(0.0, 0.025))
            if success:
                consecutive_fails = 0
                # Gain de maîtrise + bonus Effet Protégé
                gain = (0.115 if is_treatment else 0.095) * (1.0 - 0.40 * mastery[target]) + session_noise
                mastery[target] = float(np.clip(mastery[target] + max(0.01, gain), 0.08, 0.98))
                # Transfert positif réaliste vers les nœuds dépendants
                if is_treatment:
                    for nxt in NODES:
                        if target in PREREQS[nxt]:
                            mastery[nxt] = min(0.96, mastery[nxt] + 0.008)
            else:
                consecutive_fails += 1
                gain = (0.032 if is_treatment else 0.015) + session_noise * 0.5
                mastery[target] = float(np.clip(mastery[target] + max(0.0, gain), 0.08, 0.95))
                if consecutive_fails >= 3:
                    had_wheel_spinning = True

            # Léger oubli sur les nœuds non travaillés (atténué par la révision espacée en traitement)
            decay = 0.006 if is_treatment else 0.010
            for nid in NODES:
                if nid != target:
                    mastery[nid] = max(0.10, mastery[nid] - decay)

            session_means[s_idx, sess] = float(np.mean(list(mastery.values())))

        wheel_spinning_flags[s_idx] = 1 if had_wheel_spinning else 0
        final_node_mastery[s_idx, :] = [mastery[nid] for nid in NODES]

    return {
        "session_curve": [round(float(x), 4) for x in session_means.mean(axis=0)],
        "final_scores": session_means[:, -1],
        "wheel_spinning_rate": float(wheel_spinning_flags.mean()),
        "node_final_means": {
            nid: round(float(final_node_mastery[:, i].mean()), 4) for i, nid in enumerate(NODES)
        },
    }


def render_svg(ctrl_curve: list[float], treat_curve: list[float], d_val: float, p_val: float) -> str:
    w, h = 680, 340
    pad_l, pad_r, pad_t, pad_b = 58, 28, 42, 48
    plot_w = w - pad_l - pad_r
    plot_h = h - pad_t - pad_b

    def sx(i: int) -> float:
        return pad_l + (i / SESSIONS) * plot_w

    def sy(v: float) -> float:
        return pad_t + plot_h * (1.0 - max(0.0, min(1.0, v)))

    ctrl_pts = " ".join(f"{sx(i):.1f},{sy(v):.1f}" for i, v in enumerate(ctrl_curve))
    treat_pts = " ".join(f"{sx(i):.1f},{sy(v):.1f}" for i, v in enumerate(treat_curve))

    grid_lines = []
    for tick in [0.2, 0.4, 0.6, 0.8, 1.0]:
        y = sy(tick)
        grid_lines.append(
            f'<line x1="{pad_l}" y1="{y:.1f}" x2="{w - pad_r}" y2="{y:.1f}" stroke="#E5E7EB" stroke-dasharray="4 4"/>'
            f'<text x="{pad_l - 10}" y="{y + 4:.1f}" text-anchor="end" font-size="11" fill="#6B7280">{int(tick*100)}%</text>'
        )

    x_ticks = []
    for s in [0, 3, 6, 9, 12]:
        x = sx(s)
        x_ticks.append(
            f'<text x="{x:.1f}" y="{h - 18}" text-anchor="middle" font-size="11" fill="#6B7280">S{s}</text>'
        )

    p_label = "< 0.0001" if p_val < 1e-4 else f"{p_val:.4f}"

    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" font-family="Inter, system-ui, sans-serif">
  <rect width="{w}" height="{h}" rx="16" fill="#FFFFFF" stroke="#E5E7EB"/>
  <text x="{pad_l}" y="26" font-size="14" font-weight="800" fill="#111827">Simulation A/B (N=200 synthétiques · 12 séances) — Cohen's d = {d_val:.2f} (p {p_label})</text>
  {''.join(grid_lines)}
  {''.join(x_ticks)}
  <polyline fill="none" stroke="#6B7280" stroke-width="2.5" stroke-dasharray="6 4" points="{ctrl_pts}"/>
  <polyline fill="none" stroke="#111827" stroke-width="4" points="{treat_pts}"/>
  <polyline fill="none" stroke="#FFD700" stroke-width="2.2" points="{treat_pts}"/>
  <circle cx="{sx(SESSIONS):.1f}" cy="{sy(treat_curve[-1]):.1f}" r="5.5" fill="#FFD700" stroke="#111827" stroke-width="2"/>
  <circle cx="{sx(SESSIONS):.1f}" cy="{sy(ctrl_curve[-1]):.1f}" r="4.5" fill="#6B7280"/>
  <rect x="{pad_l + 10}" y="{pad_t + 8}" width="265" height="46" rx="8" fill="#F9FAFB" stroke="#E5E7EB"/>
  <line x1="{pad_l + 22}" y1="{pad_t + 24}" x2="{pad_l + 48}" y2="{pad_t + 24}" stroke="#111827" stroke-width="4"/>
  <line x1="{pad_l + 22}" y1="{pad_t + 24}" x2="{pad_l + 48}" y2="{pad_t + 24}" stroke="#FFD700" stroke-width="2"/>
  <text x="{pad_l + 56}" y="{pad_t + 28}" font-size="11" font-weight="700" fill="#111827">Sankofa Causal-BKT ({treat_curve[-1]*100:.1f}%)</text>
  <line x1="{pad_l + 22}" y1="{pad_t + 42}" x2="{pad_l + 48}" y2="{pad_t + 42}" stroke="#6B7280" stroke-width="2.5" stroke-dasharray="5 3"/>
  <text x="{pad_l + 56}" y="{pad_t + 46}" font-size="11" fill="#374151">Contrôle linéaire ({ctrl_curve[-1]*100:.1f}%)</text>
</svg>
"""


def main() -> None:
    rng = np.random.default_rng(42)
    ctrl = simulate_group(rng, is_treatment=False)
    treat = simulate_group(rng, is_treatment=True)

    t_stat, df, p_val = welch_t_test(treat["final_scores"], ctrl["final_scores"])
    d_val = cohens_d(treat["final_scores"], ctrl["final_scores"])

    ctrl_final = float(np.mean(ctrl["final_scores"]))
    treat_final = float(np.mean(treat["final_scores"]))
    gain_pts = (treat_final - ctrl_final) * 100.0
    ws_reduction_pct = (
        ((ctrl["wheel_spinning_rate"] - treat["wheel_spinning_rate"]) / ctrl["wheel_spinning_rate"]) * 100.0
        if ctrl["wheel_spinning_rate"] > 0
        else 0.0
    )

    out_dir = Path(__file__).resolve().parent / "results"
    out_dir.mkdir(parents=True, exist_ok=True)

    results = {
        "is_synthetic": True,
        "seed": 42,
        "n_total": 2 * N_PER_GROUP,
        "n_control": N_PER_GROUP,
        "n_treatment": N_PER_GROUP,
        "sessions": SESSIONS,
        "control_final_mastery": round(ctrl_final, 4),
        "treatment_final_mastery": round(treat_final, 4),
        "mastery_gain_points": round(gain_pts, 2),
        "cohens_d": round(d_val, 3),
        "welch_t_stat": round(t_stat, 3),
        "welch_df": round(df, 1),
        "p_value": float(f"{p_val:.2e}") if p_val < 1e-4 else round(p_val, 6),
        "control_wheel_spinning_rate": round(ctrl["wheel_spinning_rate"], 4),
        "treatment_wheel_spinning_rate": round(treat["wheel_spinning_rate"], 4),
        "wheel_spinning_reduction_pct": round(ws_reduction_pct, 1),
        "control_curve": ctrl["session_curve"],
        "treatment_curve": treat["session_curve"],
        "control_node_means": ctrl["node_final_means"],
        "treatment_node_means": treat["node_final_means"],
    }

    (out_dir / "ab_simulation_results.json").write_text(
        json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    (out_dir / "ab_learning_curves.svg").write_text(
        render_svg(ctrl["session_curve"], treat["session_curve"], d_val, p_val),
        encoding="utf-8",
    )
    print(json.dumps({k: results[k] for k in ["mastery_gain_points", "cohens_d", "welch_t_stat", "p_value", "wheel_spinning_reduction_pct"]}, indent=2))


if __name__ == "__main__":
    main()

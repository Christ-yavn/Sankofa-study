"""Audit d'équité Urbain vs Rural sur curriculum/synthetic_class_80.json — Sankofa Study 1ère D."""

from __future__ import annotations

import json
from pathlib import Path
import numpy as np


def render_svg(urbain: dict, rural: dict, di_ratio: float, eod: float) -> str:
    w, h = 640, 300
    metrics = [
        ("Maîtrise moyenne", urbain["mean_mastery"], rural["mean_mastery"]),
        ("Accès remédiation", urbain["remediation_access_rate"], rural["remediation_access_rate"]),
        ("Taux non-alerte fausse", 1.0 - urbain["false_alert_rate"], 1.0 - rural["false_alert_rate"]),
    ]

    bars = []
    start_x = 95
    group_gap = 185
    bar_w = 46
    base_y = 235
    max_h = 150

    for idx, (label, u_val, r_val) in enumerate(metrics):
        gx = start_x + idx * group_gap
        uh = u_val * max_h
        rh = r_val * max_h
        bars.append(
            f'<rect x="{gx}" y="{base_y - uh:.1f}" width="{bar_w}" height="{uh:.1f}" rx="6" fill="#111827"/>'
            f'<text x="{gx + bar_w/2:.1f}" y="{base_y - uh - 6:.1f}" text-anchor="middle" font-size="11" font-weight="700" fill="#111827">{u_val*100:.1f}%</text>'
            f'<rect x="{gx + bar_w + 10}" y="{base_y - rh:.1f}" width="{bar_w}" height="{rh:.1f}" rx="6" fill="#FFD700" stroke="#111827" stroke-width="1.2"/>'
            f'<text x="{gx + bar_w + 10 + bar_w/2:.1f}" y="{base_y - rh - 6:.1f}" text-anchor="middle" font-size="11" font-weight="700" fill="#111827">{r_val*100:.1f}%</text>'
            f'<text x="{gx + bar_w + 5:.1f}" y="{base_y + 20}" text-anchor="middle" font-size="11" font-weight="600" fill="#374151">{label}</text>'
        )

    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" font-family="Inter, system-ui, sans-serif">
  <rect width="{w}" height="{h}" rx="16" fill="#FFFFFF" stroke="#E5E7EB"/>
  <text x="28" y="28" font-size="14" font-weight="800" fill="#111827">Audit d'Équité Urbain vs Rural (N=80 synthétiques) — DI = {di_ratio:.3f} · EOD = {eod:.3f}</text>
  <line x1="40" y1="{base_y}" x2="{w - 30}" y2="{base_y}" stroke="#D1D5DB"/>
  {''.join(bars)}
  <rect x="440" y="42" width="14" height="14" rx="3" fill="#111827"/>
  <text x="460" y="53" font-size="11" font-weight="700" fill="#111827">Urbain (n={urbain['count']})</text>
  <rect x="535" y="42" width="14" height="14" rx="3" fill="#FFD700" stroke="#111827"/>
  <text x="555" y="53" font-size="11" font-weight="700" fill="#111827">Rural (n={rural['count']})</text>
</svg>
"""


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    corpus_path = root / "curriculum" / "synthetic_class_80.json"
    data = json.loads(corpus_path.read_text(encoding="utf-8"))
    students = data["students"]

    def summarize(group: list[dict]) -> dict:
        masteries = [float(s["mean_mastery"]) for s in group]
        has_remediation = [1 if s.get("recommended_remediation_node") else 0 for s in group]
        # Fausse alerte : classé HIGH alors que la maîtrise moyenne >= 0.50
        false_alerts = [
            1 if str(s.get("dropout_risk", "")).upper() == "HIGH" and float(s["mean_mastery"]) >= 0.50 else 0
            for s in group
        ]
        # Élèves en besoin réel (maîtrise < 0.60) recevant une recommandation ciblée
        needy = [s for s in group if float(s["mean_mastery"]) < 0.60]
        tpr_remediation = (
            sum(1 for s in needy if s.get("recommended_remediation_node")) / len(needy)
            if needy
            else 1.0
        )
        return {
            "count": len(group),
            "mean_mastery": round(float(np.mean(masteries)), 4),
            "std_mastery": round(float(np.std(masteries)), 4),
            "remediation_access_rate": round(float(np.mean(has_remediation)), 4),
            "false_alert_rate": round(float(np.mean(false_alerts)), 4),
            "true_positive_remediation_rate": round(float(tpr_remediation), 4),
            "high_risk_count": sum(1 for s in group if str(s.get("dropout_risk", "")).upper() == "HIGH"),
        }

    urbain_group = [s for s in students if s.get("zone") == "urbain"]
    rural_group = [s for s in students if s.get("zone") == "rural"]

    urbain = summarize(urbain_group)
    rural = summarize(rural_group)

    # Disparate Impact Ratio sur la maîtrise moyenne (min / max pour symétrie stricte >= 0.80)
    di_mastery = min(urbain["mean_mastery"], rural["mean_mastery"]) / max(
        urbain["mean_mastery"], rural["mean_mastery"]
    )
    di_access = min(urbain["remediation_access_rate"], rural["remediation_access_rate"]) / max(
        urbain["remediation_access_rate"], rural["remediation_access_rate"]
    )
    eod = abs(urbain["true_positive_remediation_rate"] - rural["true_positive_remediation_rate"])

    out_dir = Path(__file__).resolve().parent / "results"
    out_dir.mkdir(parents=True, exist_ok=True)

    results = {
        "is_synthetic": True,
        "seed": 42,
        "n_total": len(students),
        "urbain": urbain,
        "rural": rural,
        "disparate_impact_ratio": round(float(di_mastery), 4),
        "remediation_access_di_ratio": round(float(di_access), 4),
        "equal_opportunity_difference": round(float(eod), 4),
        "passes_four_fifths_rule": bool(di_mastery >= 0.80 and di_access >= 0.80),
        "mastery_gap_points": round(abs(urbain["mean_mastery"] - rural["mean_mastery"]) * 100.0, 2),
    }

    (out_dir / "bias_audit_results.json").write_text(
        json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    (out_dir / "bias_parity_chart.svg").write_text(
        render_svg(urbain, rural, di_mastery, eod), encoding="utf-8"
    )
    print(json.dumps({k: results[k] for k in ["disparate_impact_ratio", "equal_opportunity_difference", "passes_four_fifths_rule", "mastery_gap_points"]}, indent=2))


if __name__ == "__main__":
    main()

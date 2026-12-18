"""Modèle économique multi-échelle (1 000 / 100 000 / 1 000 000 élèves) — Sankofa Study 1ère D.

Taux fixe documenté : 1 USD = 600 FCFA.
Compare 3 régimes :
1. API Propriétaire Cloud (facturation au token + voix/OCR cloud)
2. Sankofa Standard (GPU open-weights auto-hébergé mutualisé + PWA offline)
3. Sankofa Mode Crise Budgétaire (-80 %) (100 % PWA offline + mini-PC/Raspberry Pi établissement + cache partagé)
"""

from __future__ import annotations

import json
import math
from pathlib import Path

FX_FCFA_PER_USD = 600
SCALES = [1_000, 100_000, 1_000_000]


def compute_scale_row(n_students: int) -> dict:
    # 1. API Propriétaire Cloud : ~28 USD/élève/an à 1K, léger rabais volume à 1M (~21 USD)
    cloud_usd = 28.0 if n_students <= 1_000 else (24.0 if n_students <= 100_000 else 21.0)
    cloud_fcfa = round(cloud_usd * FX_FCFA_PER_USD)

    # 2. Sankofa Standard :
    # - Serveurs GPU open-weights mutualisés (1 nœud Dual GPU amorti sur 3 ans + électricité/hébergement pour 5 000 élèves actifs)
    # - Maintenance logicielle mutualisée + distribution PWA (capsules < 15 Ko)
    gpu_nodes = max(1, math.ceil(n_students / 5_000))
    annual_gpu_usd = gpu_nodes * 2_400.0
    ops_fixed_usd = 1_800.0 + 0.35 * n_students
    sankofa_std_usd = (annual_gpu_usd + ops_fixed_usd) / n_students
    sankofa_std_fcfa = round(sankofa_std_usd * FX_FCFA_PER_USD)

    # 3. Sankofa Mode Crise Budgétaire (-80 %) :
    # - 0 GPU cloud, 100 % PWA offline + moteur socratique/SymPy local + 1 mini-PC / Raspberry Pi par lycée (~1 000 élèves, 180 USD amorti 3 ans = 60 USD/an)
    # - Synchronisation CRDT sur clé USB ou Wi-Fi local établissement + cache partagé des capsules
    schools = max(1, math.ceil(n_students / 1_000))
    annual_edge_usd = schools * 60.0
    minimal_ops_usd = 350.0 + 0.08 * n_students
    sankofa_crisis_usd = min(sankofa_std_usd * 0.20, (annual_edge_usd + minimal_ops_usd) / n_students)
    sankofa_crisis_fcfa = round(sankofa_crisis_usd * FX_FCFA_PER_USD)

    savings_vs_cloud_pct = round((1.0 - sankofa_std_usd / cloud_usd) * 100.0, 1)
    crisis_reduction_pct = round((1.0 - sankofa_crisis_usd / sankofa_std_usd) * 100.0, 1)

    return {
        "scale": n_students,
        "scale_label": f"{n_students:,}".replace(",", " "),
        "proprietary_cloud": {
            "cost_per_student_usd": round(cloud_usd, 2),
            "cost_per_student_fcfa": cloud_fcfa,
            "total_annual_fcfa": cloud_fcfa * n_students,
        },
        "sankofa_standard": {
            "cost_per_student_usd": round(sankofa_std_usd, 2),
            "cost_per_student_fcfa": sankofa_std_fcfa,
            "total_annual_fcfa": sankofa_std_fcfa * n_students,
            "savings_vs_cloud_pct": savings_vs_cloud_pct,
        },
        "sankofa_crisis_minus_80": {
            "cost_per_student_usd": round(sankofa_crisis_usd, 2),
            "cost_per_student_fcfa": sankofa_crisis_fcfa,
            "total_annual_fcfa": sankofa_crisis_fcfa * n_students,
            "reduction_vs_standard_pct": crisis_reduction_pct,
            "continuity_strategy_fr": (
                "100 % PWA hors-ligne + moteur mathématique et socratique local + "
                "mutualisation sur 1 mini-PC/Raspberry Pi par lycée (synchronisation locale et cache partagé)."
            ),
        },
    }


def render_svg(rows: list[dict]) -> str:
    w, h = 680, 320
    base_y = 245
    max_usd = 30.0
    max_h = 165.0
    bars = []

    for idx, row in enumerate(rows):
        gx = 85 + idx * 205
        vals = [
            (row["proprietary_cloud"]["cost_per_student_usd"], "#9CA3AF"),
            (row["sankofa_standard"]["cost_per_student_usd"], "#111827"),
            (row["sankofa_crisis_minus_80"]["cost_per_student_usd"], "#FFD700"),
        ]
        for b_idx, (val, color) in enumerate(vals):
            bh = max(4.0, (val / max_usd) * max_h)
            bx = gx + b_idx * 44
            stroke = ' stroke="#111827" stroke-width="1.2"' if color == "#FFD700" else ""
            bars.append(
                f'<rect x="{bx}" y="{base_y - bh:.1f}" width="36" height="{bh:.1f}" rx="5" fill="{color}"{stroke}/>'
                f'<text x="{bx + 18}" y="{base_y - bh - 6:.1f}" text-anchor="middle" font-size="10" font-weight="700" fill="#111827">${val:.2f}</text>'
            )
        bars.append(
            f'<text x="{gx + 62}" y="{base_y + 22}" text-anchor="middle" font-size="11" font-weight="700" fill="#111827">{row["scale_label"]} élèves</text>'
        )

    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" font-family="Inter, system-ui, sans-serif">
  <rect width="{w}" height="{h}" rx="16" fill="#FFFFFF" stroke="#E5E7EB"/>
  <text x="28" y="28" font-size="14" font-weight="800" fill="#111827">Coût annuel par élève (USD · 1 USD = 600 FCFA) — Passage à l'échelle</text>
  <line x1="45" y1="{base_y}" x2="{w - 30}" y2="{base_y}" stroke="#D1D5DB"/>
  {''.join(bars)}
  <rect x="45" y="282" width="12" height="12" rx="3" fill="#9CA3AF"/>
  <text x="63" y="292" font-size="11" fill="#374151">API Propriétaire Cloud</text>
  <rect x="215" y="282" width="12" height="12" rx="3" fill="#111827"/>
  <text x="233" y="292" font-size="11" font-weight="700" fill="#111827">Sankofa Standard</text>
  <rect x="370" y="282" width="12" height="12" rx="3" fill="#FFD700" stroke="#111827"/>
  <text x="388" y="292" font-size="11" font-weight="700" fill="#111827">Sankofa Mode Crise (-80 %)</text>
</svg>
"""


def main() -> None:
    rows = [compute_scale_row(n) for n in SCALES]
    out_dir = Path(__file__).resolve().parent / "results"
    out_dir.mkdir(parents=True, exist_ok=True)

    results = {
        "fx_fcfa_per_usd": FX_FCFA_PER_USD,
        "scales": rows,
    }
    (out_dir / "economic_model_results.json").write_text(
        json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    (out_dir / "economic_scaling.svg").write_text(render_svg(rows), encoding="utf-8")
    print(json.dumps(rows, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()

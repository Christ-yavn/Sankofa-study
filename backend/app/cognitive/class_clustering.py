"""Clustering K-Means (4 îlots) sur les 80 élèves synthétiques et génération PDF (ReportLab)."""

from __future__ import annotations

import io
from typing import Any

import numpy as np
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sklearn.cluster import KMeans

NODES_ORDER = ["L2_V1", "L2_V2", "L2_V3", "L5_V1", "L5_V2", "L5_V3"]

CLUSTER_LABELS = [
    ("Îlot 1 — Consolidation des bases", "Renforcer Ensembles/Cardinal (L2_V1) et Arrangements (L2_V2) avant les combinaisons."),
    ("Îlot 2 — Maîtrise des tirages", "Distinguer tirage simultané (C_n^p), sans remise (A_n^p) et avec remise (n^p)."),
    ("Îlot 3 — Transition Probabilités", "Fiabiliser P(A∪B), l'événement contraire et la modélisation de l'univers Ω."),
    ("Îlot 4 — Approfondissement Bac", "Résoudre des situations complexes combinant équiprobabilité et dénombrement (L5_V3)."),
]


def compute_class_overview(
    students: list[dict[str, Any]], is_synthetic: bool = True
) -> dict[str, Any]:
    """Calcule la heatmap 6 nœuds, les élèves à risque et les îlots K-Means (random_state=42)."""
    if not students:
        return {
            "student_count": 0,
            "is_synthetic": is_synthetic,
            "zone_distribution": {"urbain": 0, "rural": 0},
            "heatmap": {
                nid: {"mean_mastery": 0.0, "below_50_count": 0, "mastered_count": 0}
                for nid in NODES_ORDER
            },
            "clusters": [],
            "at_risk_count": 0,
            "at_risk_students": [],
            "students": [],
        }

    matrix = np.array(
        [
            [
                float(st["bkt_state"][nid]["alpha"])
                / (float(st["bkt_state"][nid]["alpha"]) + float(st["bkt_state"][nid]["beta"]))
                for nid in NODES_ORDER
            ]
            for st in students
        ],
        dtype=float,
    )

    distinct_rows = len(np.unique(np.round(matrix, 6), axis=0))
    n_clusters = max(1, min(4, len(students), distinct_rows))
    if n_clusters == 1:
        raw_labels = np.zeros(len(students), dtype=int)
    else:
        kmeans = KMeans(n_clusters=n_clusters, random_state=42, n_init=10)
        raw_labels = kmeans.fit_predict(matrix)

    # Ordonner les clusters du niveau le plus fragile au plus avancé
    cluster_means = [
        (cid, float(matrix[raw_labels == cid].mean())) for cid in range(n_clusters)
    ]
    cluster_means.sort(key=lambda item: item[1])
    rank_map = {old_cid: new_rank for new_rank, (old_cid, _) in enumerate(cluster_means)}

    clusters_out = []
    for rank in range(n_clusters):
        member_indices = [i for i, lbl in enumerate(raw_labels) if rank_map[int(lbl)] == rank]
        member_ids = [students[i]["student_id"] for i in member_indices]
        sub_mat = matrix[member_indices]
        node_avgs = {nid: round(float(sub_mat[:, col].mean()), 4) for col, nid in enumerate(NODES_ORDER)}
        weakest = min(node_avgs, key=node_avgs.get)
        label, focus = CLUSTER_LABELS[rank] if rank < len(CLUSTER_LABELS) else (f"Îlot {rank + 1}", "Remédiation ciblée")
        clusters_out.append(
            {
                "cluster_id": rank + 1,
                "label": label,
                "pedagogical_focus": focus,
                "student_count": len(member_ids),
                "mean_mastery": round(float(sub_mat.mean()), 4),
                "weakest_node_id": weakest,
                "node_averages": node_avgs,
                "student_ids": member_ids,
            }
        )

    heatmap = {
        nid: {
            "mean_mastery": round(float(matrix[:, col].mean()), 4),
            "below_50_count": int((matrix[:, col] < 0.5).sum()),
            "mastered_count": int((matrix[:, col] >= 0.72).sum()),
        }
        for col, nid in enumerate(NODES_ORDER)
    }

    at_risk = [
        {
            "student_id": st["student_id"],
            "display_name": st.get("display_name", st["student_id"]),
            "is_synthetic": is_synthetic,
            "zone": st["zone"],
            "mean_mastery": st["mean_mastery"],
            "dropout_risk": st["dropout_risk"],
            "recommended_remediation_node": st["recommended_remediation_node"],
            "risk_signals": st["risk_signals"],
        }
        for st in students
        if st["dropout_risk"] == "HIGH"
    ]

    return {
        "is_synthetic": is_synthetic,
        "student_count": len(students),
        "zone_distribution": {
            "urbain": sum(1 for s in students if s["zone"] == "urbain"),
            "rural": sum(1 for s in students if s["zone"] == "rural"),
        },
        "heatmap": heatmap,
        "clusters": clusters_out,
        "at_risk_count": len(at_risk),
        "at_risk_students": at_risk,
        "students": [
            {
                "student_id": st["student_id"],
                "display_name": st.get("display_name", st["student_id"]),
                "completed_modules_count": st.get("completed_modules_count", 0),
                "is_synthetic": is_synthetic,
                "zone": st["zone"],
                "mean_mastery": st["mean_mastery"],
                "dropout_risk": st["dropout_risk"],
                "cluster_id": rank_map[int(raw_labels[i])] + 1,
                "recommended_remediation_node": st["recommended_remediation_node"],
            }
            for i, st in enumerate(students)
        ],
    }


def generate_teacher_worksheets_pdf(overview: dict[str, Any], curriculum: dict[str, Any]) -> bytes:
    """Génère un PDF ReportLab contenant 4 fiches TD papier différenciées (1 page par îlot)."""
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=1.8 * cm,
        rightMargin=1.8 * cm,
        topMargin=1.8 * cm,
        bottomMargin=1.8 * cm,
        title="Sankofa Study 1ère D — 4 Fiches TD Différenciées",
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "SankofaTitle",
        parent=styles["Heading1"],
        fontSize=15,
        textColor=colors.HexColor("#111827"),
        spaceAfter=6,
    )
    subtitle_style = ParagraphStyle(
        "SankofaSub",
        parent=styles["Normal"],
        fontSize=10,
        textColor=colors.HexColor("#374151"),
        spaceAfter=10,
    )
    ex_title_style = ParagraphStyle(
        "ExTitle",
        parent=styles["Heading3"],
        fontSize=11,
        textColor=colors.HexColor("#111827"),
        spaceBefore=8,
        spaceAfter=4,
    )

    exercises = curriculum.get("exercises", [])
    cluster_ex_map = {
        1: ["EX_L2_01", "EX_L2_02"],
        2: ["EX_L2_03", "EX_L2_04"],
        3: ["EX_L5_01", "EX_L5_02"],
        4: ["EX_L5_03", "EX_L5_04"],
    }
    ex_by_id = {e["id"]: e for e in exercises}

    story: list[Any] = []
    clusters = overview.get("clusters", [])
    for idx, cl in enumerate(clusters):
        cid = cl["cluster_id"]
        story.append(Paragraph(f"SANKOFA STUDY (1ère D) — Fiche TD Papier : {cl['label']}", title_style))
        story.append(
            Paragraph(
                f"Source officielle : MENA Côte d'Ivoire / DPFC — Mon École à la Maison | "
                f"Effectif de l'îlot : <b>{cl['student_count']} élèves</b> (classe synthétique anonymisée) | "
                f"Maîtrise moyenne : <b>{int(round(cl['mean_mastery'] * 100))}%</b>",
                subtitle_style,
            )
        )
        story.append(Paragraph(f"<b>Objectif pédagogique :</b> {cl['pedagogical_focus']}", styles["Normal"]))
        story.append(Spacer(1, 0.35 * cm))

        # Tableau récapitulatif des moyennes par nœud
        table_data = [["Nœud APC"] + NODES_ORDER, ["Maîtrise îlot"] + [f"{int(round(cl['node_averages'][n]*100))}%" for n in NODES_ORDER]]
        tbl = Table(table_data, hAlign="LEFT")
        tbl.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#FACC15")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#111827")),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#D1D5DB")),
                    ("ALIGN", (1, 0), (-1, -1), "CENTER"),
                    ("FONTSIZE", (0, 0), (-1, -1), 9),
                    ("PADDING", (0, 0), (-1, -1), 5),
                ]
            )
        )
        story.append(tbl)
        story.append(Spacer(1, 0.4 * cm))

        for ex_id in cluster_ex_map.get(cid, ["EX_L2_01", "EX_L2_02"]):
            ex = ex_by_id.get(ex_id)
            if not ex:
                continue
            story.append(Paragraph(f"{ex['id']} — {ex['title']} ({ex['node_id']})", ex_title_style))
            story.append(Paragraph(ex["statement_fr"], styles["Normal"]))
            story.append(Spacer(1, 0.15 * cm))
            story.append(
                Paragraph(
                    f"<i>Défi Effet Protégé (à débattre en binôme) :</i> {ex['protege_challenge']['classmate_claim_fr']}",
                    subtitle_style,
                )
            )
            story.append(
                Paragraph(
                    f"<i>Référence APC : {ex['source_officielle'] if 'source_officielle' in ex else ex['source_ref']}</i>",
                    subtitle_style,
                )
            )

        sample_ids = ", ".join(cl["student_ids"][:12]) + (" ..." if len(cl["student_ids"]) > 12 else "")
        story.append(Spacer(1, 0.3 * cm))
        story.append(Paragraph(f"<b>Identifiants synthétiques affectés (extrait) :</b> {sample_ids}", subtitle_style))

        if idx < len(clusters) - 1:
            story.append(PageBreak())

    doc.build(story)
    return buf.getvalue()


def generate_student_memo_pdf(student: dict[str, Any], memos: list[dict[str, Any]]) -> bytes:
    """Génère le PDF « Mémo d'erreurs évitées » personnalisé pour l'élève."""
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=2 * cm,
        rightMargin=2 * cm,
        topMargin=2 * cm,
        bottomMargin=2 * cm,
        title=f"Mémo d'erreurs évitées — {student['student_id']}",
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "MemoTitle",
        parent=styles["Heading1"],
        fontSize=15,
        textColor=colors.HexColor("#111827"),
        spaceAfter=8,
    )
    story: list[Any] = [
        Paragraph("SANKOFA STUDY (1ère D) — Mon Mémo d'Erreurs Évitées", title_style),
        Paragraph(
            f"Profil : <b>{student['student_id']}</b> (donnée synthétique) | Classe : {student['classe']} | "
            f"Maîtrise globale : <b>{int(round(student['mean_mastery'] * 100))}%</b>",
            styles["Normal"],
        ),
        Spacer(1, 0.5 * cm),
    ]

    if not memos:
        story.append(
            Paragraph(
                "Aucun piège enregistré pour l'instant. Réussis un exercice puis relève le défi "
                "« Effet Protégé » pour enrichir ton mémo personnel de révision avant le devoir !",
                styles["Normal"],
            )
        )
    else:
        for i, m in enumerate(memos, start=1):
            story.append(Paragraph(f"<b>{i}. Exercice {m['exercise_id']} ({m['node_id']})</b>", styles["Heading3"]))
            story.append(Paragraph(f"<b>Piège évité :</b> {m['mistake_avoided_fr']}", styles["Normal"]))
            story.append(Paragraph(f"<b>Ma réfutation validée :</b> {m['student_refutation_fr']}", styles["Normal"]))
            story.append(Spacer(1, 0.3 * cm))

    story.append(Spacer(1, 0.5 * cm))
    story.append(
        Paragraph(
            "<i>Rappel d'or 1ère D : 1) L'ordre compte-t-il ? 2) Y a-t-il remise ? "
            "3) En probabilité, vérifie toujours 0 ≤ P(A) ≤ 1.</i>",
            styles["Normal"],
        )
    )
    doc.build(story)
    return buf.getvalue()

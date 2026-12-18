"""Génération dynamique du Cours Officiel PDF (MENA / DPFC 1ère D) pour chaque leçon via ReportLab."""

from __future__ import annotations

import io
from pathlib import Path

OFFICIAL_PDF_DIR = Path(__file__).resolve().parents[2] / "data" / "official_pdfs"

OFFICIAL_PDF_FILES: dict[str, str] = {
    "L1": "1D_Maths_le_on_01_Equations_et_in_quations.pdf",
    "L2": "1D_Maths_le_on_02_D_nombrement.pdf",
    "L3": "1D_Maths_le_on_03_G_n_ralit_s_sur_les_fonctions.pdf",
    "L4": "1D_Maths_le_on_04_LIMITE_ET_CONTINUITE.pdf",
    "L5": "1D_Maths_le_on_05_PROBABILITES.pdf",
    "L6": "1D_Maths_le_on_06_DERIVATION.pdf",
    "L7": "1cmathl2.pdf",
    "L8": "1D_Maths_le_on_08_EXTENTION_DE_LA_NOTION_DE_LIMITE.pdf",
    "L9": "1D_Maths_le_on_09_Etude_et_Repr_sentation_Graphique_de_Fonction.pdf",
    "L10": "1D_Maths_Le_on_10_Angles_orient_s_et_trigonom_trie.pdf",
    "L11": "1D_Maths_le_on_11_SYSTEMES_LINEAIRES.pdf",
    "L12": "1D_Maths_le_on_12_SUITES_NUMERIQUES.pdf",
    "L13": "1D_Maths_le_on_13_Orthogonalit_dans_lespace.pdf",
    "L15": "1D_Maths_le_on_15_STATISTIQUE.pdf",
}

from typing import Any

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def generate_lesson_official_pdf(chapter: dict[str, Any]) -> bytes:
    """Retourne le vrai fichier PDF officiel Mon École à la Maison (repli ReportLab si absent)."""
    ch_id = str(chapter.get("id", ""))
    fname = OFFICIAL_PDF_FILES.get(ch_id)
    if fname:
        real_path = OFFICIAL_PDF_DIR / fname
        if real_path.exists():
            return real_path.read_bytes()
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=1.8 * cm,
        rightMargin=1.8 * cm,
        topMargin=1.6 * cm,
        bottomMargin=1.6 * cm,
        title=f"Leçon {chapter.get('lesson_number', '')} — {chapter.get('title', 'Cours')}",
        author="Sankofa Study — Programme Officiel MENA / DPFC Côte d'Ivoire",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "SankofaTitle",
        parent=styles["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=17,
        leading=22,
        textColor=colors.HexColor("#111827"),
        spaceAfter=6,
    )
    subtitle_style = ParagraphStyle(
        "SankofaSub",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=10,
        leading=14,
        textColor=colors.HexColor("#4B5563"),
        spaceAfter=10,
    )
    section_style = ParagraphStyle(
        "SankofaSection",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=12,
        leading=16,
        textColor=colors.HexColor("#111827"),
        spaceBefore=12,
        spaceAfter=6,
    )
    body_style = ParagraphStyle(
        "SankofaBody",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=10,
        leading=15,
        textColor=colors.HexColor("#1F2937"),
        spaceAfter=4,
    )
    formula_style = ParagraphStyle(
        "SankofaFormula",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=10,
        leading=15,
        textColor=colors.HexColor("#111827"),
    )

    pdf_data = chapter.get("course_pdf") or {}
    lesson_num = chapter.get("lesson_number", "")
    title = chapter.get("title", "Leçon de Mathématiques")
    source_ref = chapter.get("source_officielle", "Programme Officiel MENA / DPFC — 1ère D")
    duration_h = chapter.get("duration_hours", 6)

    story: list[Any] = []

    # Bandeau supérieur Sankofa Study (Noir graphite + filet Jaune solaire)
    banner = Table(
        [
            [
                Paragraph(
                    f"<b><font color='#FFD700'>SANKOFA STUDY</font></b>  |  "
                    f"<font color='#FFFFFF'>COURS OFFICIEL · MATHÉMATIQUES 1ÈRE D (LEÇON {lesson_num})</font>",
                    ParagraphStyle("Banner", parent=styles["Normal"], fontSize=9.5, leading=13),
                )
            ]
        ],
        colWidths=[17.4 * cm],
    )
    banner.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#111827")),
                ("TOPPADDING", (0, 0), (-1, -1), 10),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 10),
                ("LEFTPADDING", (0, 0), (-1, -1), 12),
                ("RIGHTPADDING", (0, 0), (-1, -1), 12),
                ("LINEBELOW", (0, 0), (-1, -1), 3, colors.HexColor("#FFD700")),
            ]
        )
    )
    story.append(banner)
    story.append(Spacer(1, 0.45 * cm))

    story.append(Paragraph(f"Leçon {lesson_num} : {title}", title_style))
    story.append(
        Paragraph(
            f"{pdf_data.get('subtitle', '')}<br/>"
            f"<i>Référence : {source_ref} · Volume horaire indicatif : {duration_h} h</i>",
            subtitle_style,
        )
    )

    # 1. Objectifs du programme officiel
    objectives = pdf_data.get("objectives") or []
    if objectives:
        story.append(Paragraph("1. Objectifs de la leçon (Programme APC)", section_style))
        for obj in objectives:
            story.append(Paragraph(f"• {obj}", body_style))

    # 2. Définitions essentielles
    definitions = pdf_data.get("definitions") or []
    if definitions:
        story.append(Paragraph("2. Définitions et notions clés", section_style))
        for df in definitions:
            story.append(Paragraph(f"• {df}", body_style))

    # 3. Formules et propriétés à retenir (encadré doré)
    formulas = pdf_data.get("formulas") or []
    if formulas:
        story.append(Paragraph("3. Propriétés et formules officielles à retenir", section_style))
        rows = [[Paragraph(f"▸  {fm}", formula_style)] for fm in formulas]
        box = Table(rows, colWidths=[17.4 * cm])
        box.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#FFFBEB")),
                    ("BOX", (0, 0), (-1, -1), 1.2, colors.HexColor("#F59E0B")),
                    ("LINEBEFORE", (0, 0), (0, -1), 4, colors.HexColor("#FFD700")),
                    ("TOPPADDING", (0, 0), (-1, -1), 6),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                    ("LEFTPADDING", (0, 0), (-1, -1), 10),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                ]
            )
        )
        story.append(box)

    # 4. Exemple résolu pas à pas
    worked = pdf_data.get("worked_example")
    if worked:
        story.append(Paragraph("4. Exemple type résolu pas à pas", section_style))
        ex_box = Table([[Paragraph(worked, body_style)]], colWidths=[17.4 * cm])
        ex_box.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#F9FAFB")),
                    ("BOX", (0, 0), (-1, -1), 0.8, colors.HexColor("#D1D5DB")),
                    ("TOPPADDING", (0, 0), (-1, -1), 8),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
                    ("LEFTPADDING", (0, 0), (-1, -1), 10),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                ]
            )
        )
        story.append(ex_box)

    # 5. Piège classique au devoir
    trap = pdf_data.get("key_trap")
    if trap:
        story.append(Paragraph("5. Piège classique à éviter au devoir", section_style))
        trap_box = Table([[Paragraph(f"<b>Attention :</b> {trap}", body_style)]], colWidths=[17.4 * cm])
        trap_box.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#FEF2F2")),
                    ("BOX", (0, 0), (-1, -1), 0.8, colors.HexColor("#FCA5A5")),
                    ("TOPPADDING", (0, 0), (-1, -1), 8),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
                    ("LEFTPADDING", (0, 0), (-1, -1), 10),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                ]
            )
        )
        story.append(trap_box)

    story.append(Spacer(1, 0.7 * cm))
    story.append(
        Paragraph(
            "<font size='8.5' color='#6B7280'>Document pédagogique généré par Sankofa Study · "
            "Conforme au programme officiel MENA / DPFC Côte d'Ivoire (Première D).</font>",
            styles["Normal"],
        )
    )

    doc.build(story)
    return buf.getvalue()

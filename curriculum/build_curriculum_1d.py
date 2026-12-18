#!/usr/bin/env python3
"""
Générateur et validateur mathématique du corpus officiel Sankofa Study (1ère D — Côte d'Ivoire).
Source officielle : MENA Côte d'Ivoire / DPFC — Mon École à la Maison.
Conformité NAWEIL Hackathon :
  - 14 leçons officielles 1ère D (L2 Dénombrement & L5 Probabilité actifs)
  - Vérification mathématique exacte via SymPy / math.comb / math.perm / Fraction
  - Capsules interactives 100 % hors-ligne (< 15 Ko chacune)
  - Classe synthétique anonymisée de 80 élèves (seed=42, is_synthetic=true, zéro PII)
"""

from __future__ import annotations

import json
import math
import random
import re
from fractions import Fraction
from pathlib import Path
from typing import Any

import sympy as sp

OUTPUT_DIR = Path(__file__).resolve().parent
OFFICIAL_SOURCE = "MENA Côte d'Ivoire / DPFC — Mon École à la Maison"
ALLOWED_VISUAL_TYPES = {
    "VENN_LAB",
    "CHOICE_TREE",
    "ORDER_SLOTS",
    "URN_SIM",
    "STEP_FORMULA",
    "LIFE_ANALOGY",
}
MAX_CAPSULE_BYTES = 15 * 1024  # 15 Ko strict


def build_chapters() -> list[dict[str, Any]]:
    """Les 14 leçons officielles du programme de Mathématiques 1ère D (Côte d'Ivoire)."""
    comp_1 = (
        "Compétence 1 : Traiter une situation relative aux calculs algébriques "
        "et aux fonctions"
    )
    comp_2 = (
        "Compétence 2 : Traiter une situation relative à la modélisation "
        "de phénomènes aléatoires, à l'organisation et au traitement des données"
    )
    comp_3 = (
        "Compétence 3 : Traiter une situation relative à la géométrie du plan, "
        "à la géométrie de l'espace et aux transformations du plan"
    )

    raw_chapters = [
        ("L1", 1, "Équations et inéquations du second degré dans ℝ", comp_1, 10, "preview"),
        ("L2", 2, "Dénombrement", comp_2, 10, "active"),
        ("L3", 3, "Généralités sur les fonctions", comp_1, 8, "preview"),
        ("L4", 4, "Limites et continuité", comp_1, 8, "preview"),
        ("L5", 5, "Probabilité", comp_2, 8, "active"),
        ("L6", 6, "Dérivation", comp_1, 10, "preview"),
        ("L7", 7, "Barycentre", comp_3, 8, "preview"),
        ("L8", 8, "Extension de la notion de limite", comp_1, 8, "preview"),
        ("L9", 9, "Étude et représentation graphique d'une fonction", comp_1, 10, "preview"),
        ("L10", 10, "Angles orientés et trigonométrie", comp_3, 10, "preview"),
        ("L11", 11, "Systèmes d'équations linéaires dans ℝ² et ℝ³", comp_1, 8, "preview"),
        ("L12", 12, "Suites numériques", comp_1, 10, "preview"),
        ("L13", 13, "Orthogonalité dans l'espace", comp_3, 8, "preview"),
        ("L15", 15, "Statistique à une variable", comp_2, 8, "preview"),
    ]

    chapters = []
    for code, number, title, competence, duration_h, status in raw_chapters:
        chapters.append(
            {
                "id": code,
                "lesson_number": number,
                "title": title,
                "competence_apc": competence,
                "duration_hours": duration_h,
                "source_officielle": OFFICIAL_SOURCE,
                "validation_status": "VALIDATED_BY_TEACHER",
                "status": status,
                "nodes": (
                    ["L2_V1", "L2_V2", "L2_V3"]
                    if code == "L2"
                    else (["L5_V1", "L5_V2", "L5_V3"] if code == "L5" else [])
                ),
            }
        )
    return chapters


def build_causal_graph() -> dict[str, Any]:
    """Graphe causal à 6 nœuds pour le moteur Causal-BKT."""
    nodes = [
        {
            "id": "L2_V1",
            "chapter_id": "L2",
            "title": "Ensembles finis, Cardinal, Réunion/Intersection, Complémentaire, Produit cartésien",
            "short_label": "Ensembles & Cardinal",
            "prerequisites": [],
            "bkt_defaults": {"p_init": 0.45, "p_transit": 0.25, "p_slip": 0.10, "p_guess": 0.15},
        },
        {
            "id": "L2_V2",
            "chapter_id": "L2",
            "title": "p-uplets n^p, Arrangements A_n^p, Permutations n!",
            "short_label": "p-uplets, Arrangements & Permutations",
            "prerequisites": ["L2_V1"],
            "bkt_defaults": {"p_init": 0.35, "p_transit": 0.22, "p_slip": 0.12, "p_guess": 0.12},
        },
        {
            "id": "L2_V3",
            "chapter_id": "L2",
            "title": "Combinaisons C_n^p, Tableau des 4 tirages, Au moins / Au plus",
            "short_label": "Combinaisons & 4 Tirages",
            "prerequisites": ["L2_V1", "L2_V2"],
            "bkt_defaults": {"p_init": 0.30, "p_transit": 0.20, "p_slip": 0.12, "p_guess": 0.10},
        },
        {
            "id": "L5_V1",
            "chapter_id": "L5",
            "title": "Expérience aléatoire, Univers Ω, Événements, Incompatibilité",
            "short_label": "Univers Ω & Événements",
            "prerequisites": ["L2_V1", "L2_V2"],
            "bkt_defaults": {"p_init": 0.40, "p_transit": 0.24, "p_slip": 0.10, "p_guess": 0.15},
        },
        {
            "id": "L5_V2",
            "chapter_id": "L5",
            "title": "Probabilité, P(A∪B), Événement contraire P(Ā)=1-P(A)",
            "short_label": "Calcul de Probabilité & Contraire",
            "prerequisites": ["L5_V1", "L2_V1"],
            "bkt_defaults": {"p_init": 0.35, "p_transit": 0.22, "p_slip": 0.11, "p_guess": 0.12},
        },
        {
            "id": "L5_V3",
            "chapter_id": "L5",
            "title": "Équiprobabilité P(A)=Card(A)/Card(Ω) & Combinaisons/Arrangements",
            "short_label": "Équiprobabilité & Dénombrement",
            "prerequisites": ["L5_V2", "L2_V3"],
            "bkt_defaults": {"p_init": 0.25, "p_transit": 0.18, "p_slip": 0.12, "p_guess": 0.10},
        },
    ]

    edges = [
        {"from": prereq, "to": node["id"], "causal_weight": 0.75}
        for node in nodes
        for prereq in node["prerequisites"]
    ]
    return {"nodes": nodes, "edges": edges}


def build_motion_capsules() -> dict[str, dict[str, Any]]:
    """6 Vidéos Codées Interactives (< 15 Ko chacune, 60–85 s, 100 % hors-ligne)."""
    return {
        "L2_V1": {
            "node_id": "L2_V1",
            "chapter_id": "L2",
            "title": "Compter sans double-compter : le défi OISSU",
            "duration_sec": 72,
            "offline_ready": True,
            "intro_tutor_3lines": [
                "Quand deux groupes se chevauchent, additionner leurs effectifs compte les personnes communes deux fois.",
                "Dans la classe de 1ère D pour l'OISSU, 5 élèves font à la fois Handball et Basketball.",
                "Voyons comment le diagramme de Venn et le complémentaire donnent le nombre exact de maillots."
            ],
            "scenes": [
                {
                    "scene_id": "L2_V1_S1",
                    "start_sec": 0,
                    "end_sec": 18,
                    "visual_type": "LIFE_ANALOGY",
                    "props": {
                        "context": "OISSU Lycée — 25 élèves en 1ère D",
                        "total_n": 25,
                        "group_a": {"label": "Handball", "count": 15},
                        "group_b": {"label": "Basketball", "count": 10},
                        "both": 5,
                        "sliders": [{"name": "n", "label": "Total élèves", "min": 15, "max": 40, "default": 25}]
                    },
                    "narration_fr": "Pour l'OISSU, le proviseur compte 25 élèves : 15 au Handball, 10 au Basketball et 5 qui pratiquent les deux sports.",
                    "narration_simple_fr": "Il y a 25 élèves en tout : 15 font du Hand, 10 du Basket, et 5 font les deux.",
                    "subtitles": [
                        {"t_start": 0, "t_end": 9, "text": "25 élèves en 1ère D : 15 au Handball et 10 au Basketball."},
                        {"t_start": 9, "t_end": 18, "text": "Attention : 5 élèves pratiquent les deux sports !"}
                    ]
                },
                {
                    "scene_id": "L2_V1_S2",
                    "start_sec": 18,
                    "end_sec": 42,
                    "visual_type": "VENN_LAB",
                    "props": {
                        "set_a_label": "H (Handball)",
                        "set_b_label": "B (Basketball)",
                        "card_u": 25,
                        "card_a": 15,
                        "card_b": 10,
                        "card_inter": 5,
                        "sliders": [
                            {"name": "n", "label": "Card(Ω)", "min": 20, "max": 35, "default": 25},
                            {"name": "p", "label": "Card(H∩B)", "min": 0, "max": 10, "default": 5}
                        ]
                    },
                    "narration_fr": "Si on fait 15 + 10 = 25, les 5 élèves de l'intersection H inter B ont été comptés deux fois. On les retire une fois : Card(H ∪ B) = 15 + 10 - 5 = 20.",
                    "narration_simple_fr": "15 + 10 compte les 5 du milieu deux fois. On enlève 5 : ça fait 20 sportifs.",
                    "subtitles": [
                        {"t_start": 18, "t_end": 30, "text": "Card(H ∪ B) = Card(H) + Card(B) - Card(H ∩ B)."},
                        {"t_start": 30, "t_end": 42, "text": "15 + 10 - 5 = 20 élèves pratiquent au moins un sport."}
                    ]
                },
                {
                    "scene_id": "L2_V1_S3",
                    "start_sec": 42,
                    "end_sec": 60,
                    "visual_type": "STEP_FORMULA",
                    "props": {
                        "formula_latex": "\\text{Card}(\\overline{H \\cup B}) = \\text{Card}(E) - \\text{Card}(H \\cup B) = 25 - 20 = 5",
                        "steps": [
                            "Card(H ∪ B) = 15 + 10 - 5 = 20",
                            "Complémentaire = 25 - 20 = 5 élèves sans sport"
                        ],
                        "sliders": [{"name": "p", "label": "Intersection", "min": 0, "max": 10, "default": 5}]
                    },
                    "narration_fr": "Ceux qui ne pratiquent aucun sport forment le complémentaire dans la classe : 25 moins 20 égale 5 élèves.",
                    "narration_simple_fr": "Sur 25 élèves, 20 font du sport, donc 25 - 20 = 5 n'en font aucun.",
                    "subtitles": [
                        {"t_start": 42, "t_end": 60, "text": "Complémentaire : 25 - 20 = 5 élèves ne font aucun sport."}
                    ]
                },
                {
                    "scene_id": "L2_V1_S4",
                    "start_sec": 60,
                    "end_sec": 72,
                    "visual_type": "CHOICE_TREE",
                    "props": {
                        "levels": [
                            {"label": "Maillot (n=3)", "choices": ["Jaune", "Blanc", "Noir"]},
                            {"label": "Short (p=2)", "choices": ["Noir", "Blanc"]}
                        ],
                        "product_formula": "Card(A × B) = 3 × 2 = 6",
                        "sliders": [
                            {"name": "n", "label": "Maillots n", "min": 2, "max": 5, "default": 3},
                            {"name": "p", "label": "Shorts p", "min": 2, "max": 4, "default": 2}
                        ]
                    },
                    "narration_fr": "Enfin, pour associer 1 maillot parmi 3 et 1 short parmi 2, le produit cartésien donne 3 fois 2 égale 6 tenues.",
                    "narration_simple_fr": "3 maillots fois 2 shorts = 6 tenues différentes : c'est le produit cartésien.",
                    "subtitles": [
                        {"t_start": 60, "t_end": 72, "text": "Produit cartésien : Card(A × B) = Card(A) × Card(B)."}
                    ]
                }
            ],
            "illusion_thermometer": {
                "question": "Dans une classe de 30 élèves, 18 aiment les Maths, 12 la Physique et 6 aiment les deux. Combien aiment au moins une des deux matières ?",
                "options": ["30", "24", "18", "36"],
                "correct_index": 1,
                "time_limit_sec": 10,
                "explanation_if_right": "Exact ! 18 + 12 - 6 = 24, tu n'as pas compté les 6 deux fois.",
                "explanation_if_wrong": "Attention au double comptage : il faut soustraire l'intersection (18 + 12 - 6 = 24)."
            },
            "fallback_analogies": [
                {
                    "mode": "vie_ivoirienne",
                    "title": "Façon 2 : La cantine (Attiéké et Alloco)",
                    "explanation_fr": "25 élèves passent à la cantine : 15 prennent de l'attiéké, 10 de l'alloco et 5 prennent les deux dans leur assiette. Ceux qui ont pris au moins un plat sont 15 + 10 - 5 = 20 ; les 5 autres n'ont pris aucun des deux."
                },
                {
                    "mode": "petits_nombres",
                    "title": "Façon 3 : Petits nombres (n=3, p=2)",
                    "explanation_fr": "Avec seulement 3 élèves {A, B, C} : Hand = {A, B} (2), Basket = {B, C} (2), les deux = {B} (1). Réunion = {A, B, C} soit 2 + 2 - 1 = 3 élèves (pas 4 !)."
                }
            ]
        },
        "L2_V2": {
            "node_id": "L2_V2",
            "chapter_id": "L2",
            "title": "L'ordre compte : Code téléphone, Parking & KENDAL",
            "duration_sec": 78,
            "offline_ready": True,
            "intro_tutor_3lines": [
                "Dès que l'ordre change le résultat, on pose une seule question : peut-on répéter un élément ?",
                "Avec répétition, c'est un p-uplet (n^p) ; sans répétition, c'est un arrangement (A_n^p).",
                "Et si on range absolument tous les éléments, l'arrangement devient une permutation (n!)."
            ],
            "scenes": [
                {
                    "scene_id": "L2_V2_S1",
                    "start_sec": 0,
                    "end_sec": 22,
                    "visual_type": "ORDER_SLOTS",
                    "props": {
                        "scenario": "Numéro de téléphone en Côte d'Ivoire (10 chiffres)",
                        "n": 10,
                        "p": 4,
                        "repetition": True,
                        "formula": "10^p",
                        "sliders": [
                            {"name": "n", "label": "Chiffres n", "min": 2, "max": 10, "default": 10},
                            {"name": "p", "label": "Longueur p", "min": 2, "max": 10, "default": 4}
                        ]
                    },
                    "narration_fr": "Pour un code de téléphone, l'ordre compte et on peut répéter un chiffre. Chaque case offre 10 choix : pour p chiffres, on a 10 puissance p codes, c'est un p-uplet.",
                    "narration_simple_fr": "Chaque case a 10 choix possibles, même si un chiffre revient : on fait 10 × 10 × ... = 10^p.",
                    "subtitles": [
                        {"t_start": 0, "t_end": 11, "text": "Ordre important + répétition autorisée = p-uplet (n^p)."},
                        {"t_start": 11, "t_end": 22, "text": "En Côte d'Ivoire, 10 chiffres donnent 10^10 numéros théoriques."}
                    ]
                },
                {
                    "scene_id": "L2_V2_S2",
                    "start_sec": 22,
                    "end_sec": 48,
                    "visual_type": "ORDER_SLOTS",
                    "props": {
                        "scenario": "Parking de 5 places pour 3 voitures",
                        "n": 5,
                        "p": 3,
                        "repetition": False,
                        "formula": "A_5^3 = 5 × 4 × 3 = 60",
                        "sliders": [
                            {"name": "n", "label": "Places n", "min": 3, "max": 8, "default": 5},
                            {"name": "p", "label": "Voitures p", "min": 1, "max": 5, "default": 3}
                        ]
                    },
                    "narration_fr": "Sur un parking de 5 places, 3 voitures ne peuvent pas occuper la même place. La 1re a 5 choix, la 2e en a 4, la 3e en a 3 : A_5^3 = 5 × 4 × 3 = 60 façons.",
                    "narration_simple_fr": "Une voiture ne peut pas prendre une place déjà prise : 5 choix, puis 4, puis 3 = 60.",
                    "subtitles": [
                        {"t_start": 22, "t_end": 35, "text": "Ordre important + SANS répétition = Arrangement A_n^p."},
                        {"t_start": 35, "t_end": 48, "text": "Parking 5 places, 3 voitures : A_5^3 = 5 × 4 × 3 = 60."}
                    ]
                },
                {
                    "scene_id": "L2_V2_S3",
                    "start_sec": 48,
                    "end_sec": 66,
                    "visual_type": "STEP_FORMULA",
                    "props": {
                        "scenario": "Anagrammes du nom KENDAL",
                        "letters": ["K", "E", "N", "D", "A", "L"],
                        "formula_latex": "A_6^6 = 6! = 6 \\times 5 \\times 4 \\times 3 \\times 2 \\times 1 = 720",
                        "sliders": [{"name": "n", "label": "Lettres distinctes n", "min": 2, "max": 7, "default": 6}]
                    },
                    "narration_fr": "Combien de mots former avec les 6 lettres distinctes de KENDAL ? On range les 6 lettres sur 6 places : c'est une permutation, 6 factorielle égale 720.",
                    "narration_simple_fr": "Pour ranger les 6 lettres de KENDAL, on fait 6 × 5 × 4 × 3 × 2 × 1 = 720.",
                    "subtitles": [
                        {"t_start": 48, "t_end": 66, "text": "Permutation de 6 lettres (KENDAL) : 6! = 720 mots."}
                    ]
                },
                {
                    "scene_id": "L2_V2_S4",
                    "start_sec": 66,
                    "end_sec": 78,
                    "visual_type": "CHOICE_TREE",
                    "props": {
                        "decision": "Ordre important ?",
                        "branches": [
                            {"label": "Avec répétition", "formula": "n^p"},
                            {"label": "Sans répétition (p < n)", "formula": "A_n^p = n!/(n-p)!"},
                            {"label": "Tous les éléments (p = n)", "formula": "n!"}
                        ],
                        "sliders": [
                            {"name": "n", "label": "n", "min": 3, "max": 6, "default": 5},
                            {"name": "p", "label": "p", "min": 1, "max": 5, "default": 3}
                        ]
                    },
                    "narration_fr": "Retiens ce réflexe : ordre avec répétition donne n puissance p, sans répétition donne A_n^p, et quand p égale n, c'est n factorielle.",
                    "narration_simple_fr": "Avec répétition : n^p. Sans répétition : A_n^p. Tous rangés : n!.",
                    "subtitles": [
                        {"t_start": 66, "t_end": 78, "text": "Récapitulatif : n^p (avec répétition), A_n^p (sans), n! (tout)."}
                    ]
                }
            ],
            "illusion_thermometer": {
                "question": "On crée un podium (1er, 2e, 3e) parmi 4 coureurs. Quelle formule donne le nombre de podiums possibles ?",
                "options": ["4^3 = 64", "A_4^3 = 24", "C_4^3 = 4", "4 + 3 = 7"],
                "correct_index": 1,
                "time_limit_sec": 10,
                "explanation_if_right": "Bravo ! Un coureur ne peut pas être 1er et 2e à la fois, et l'ordre compte : A_4^3 = 4×3×2 = 24.",
                "explanation_if_wrong": "Sur un podium, l'ordre compte et on ne répète pas un coureur : c'est A_4^3 = 4×3×2 = 24."
            },
            "fallback_analogies": [
                {
                    "mode": "vie_ivoirienne",
                    "title": "Façon 2 : Bureau de classe (Président, Secrétaire, Trésorier)",
                    "explanation_fr": "Élire 3 responsables à 3 postes différents parmi 5 candidats : le 1er poste a 5 choix, le 2e a 4 choix, le 3e a 3 choix, soit 5×4×3 = 60 bureaux possibles."
                },
                {
                    "mode": "petits_nombres",
                    "title": "Façon 3 : Petits nombres (n=3, p=2) avec {A, B, C}",
                    "explanation_fr": "Avec répétition (3^2 = 9) : AA, AB, AC, BA, BB, BC, CA, CB, CC. Sans répétition (A_3^2 = 6) : AB, AC, BA, BC, CA, CB (on enlève AA, BB, CC)."
                }
            ]
        },
        "L2_V3": {
            "node_id": "L2_V3",
            "chapter_id": "L2",
            "title": "Combinaisons & les 3 tirages de la Kermesse",
            "duration_sec": 80,
            "offline_ready": True,
            "intro_tutor_3lines": [
                "Quand tu prends plusieurs objets en même temps d'une seule poignée, l'ordre n'existe plus : c'est une combinaison C_n^p.",
                "À la kermesse des 4 cartons, le même jeu rapporte 6, 12 ou 16 tee-shirts selon le mode de tirage.",
                "Maîtrise ce tableau des tirages et l'astuce « au moins » grâce au complémentaire."
            ],
            "scenes": [
                {
                    "scene_id": "L2_V3_S1",
                    "start_sec": 0,
                    "end_sec": 24,
                    "visual_type": "URN_SIM",
                    "props": {
                        "scenario": "Kermesse — 4 cartons {1, 2, 3, 4}, on tire 2 cartons",
                        "n": 4,
                        "p": 2,
                        "modes": [
                            {"id": "simultane", "label": "Simultané", "result": 6, "formula": "C_4^2"},
                            {"id": "sans_remise", "label": "Successif sans remise", "result": 12, "formula": "A_4^2"},
                            {"id": "avec_remise", "label": "Successif avec remise", "result": 16, "formula": "4^2"}
                        ],
                        "sliders": [
                            {"name": "n", "label": "Cartons n", "min": 3, "max": 8, "default": 4},
                            {"name": "p", "label": "Tirés p", "min": 1, "max": 4, "default": 2}
                        ]
                    },
                    "narration_fr": "À la kermesse, une urne contient 4 cartons numérotés de 1 à 4. On en tire 2 : en tirage simultané, {1,2} et {2,1} sont identiques, donc C_4^2 = 6 tee-shirts.",
                    "narration_simple_fr": "En prenant 2 cartons d'un coup, {1,2} = {2,1} : on divise par 2! et on obtient 6.",
                    "subtitles": [
                        {"t_start": 0, "t_end": 12, "text": "Kermesse : 4 cartons, 2 tirés. En simultané, l'ordre ne compte pas."},
                        {"t_start": 12, "t_end": 24, "text": "Tirage 1 (simultané) : C_4^2 = 6 résultats."}
                    ]
                },
                {
                    "scene_id": "L2_V3_S2",
                    "start_sec": 24,
                    "end_sec": 48,
                    "visual_type": "STEP_FORMULA",
                    "props": {
                        "formula_latex": "C_n^p = \\frac{A_n^p}{p!} = \\frac{n!}{p!(n-p)!}",
                        "comparison": [
                            "Tirage 1 (simultané) : C_4^2 = 12 / 2 = 6",
                            "Tirage 2 (successif sans remise) : A_4^2 = 4 × 3 = 12",
                            "Tirage 3 (successif avec remise) : 4^2 = 16"
                        ],
                        "sliders": [
                            {"name": "n", "label": "n", "min": 3, "max": 7, "default": 4},
                            {"name": "p", "label": "p", "min": 1, "max": 4, "default": 2}
                        ]
                    },
                    "narration_fr": "En tirage successif sans remise, l'ordre compte : A_4^2 = 12. Avec remise, on peut tirer deux fois le même carton : 4 au carré = 16, c'est le choix le plus rentable !",
                    "narration_simple_fr": "Sans remise = 12. Avec remise = 16. Comme 16 > 12 > 6, le tirage avec remise gagne le plus.",
                    "subtitles": [
                        {"t_start": 24, "t_end": 36, "text": "Tirage 2 (sans remise) : A_4^2 = 12 ; Tirage 3 (avec remise) : 4^2 = 16."},
                        {"t_start": 36, "t_end": 48, "text": "Pourquoi C_n^p = A_n^p / p! ? Car on retire les p! ordres identiques."}
                    ]
                },
                {
                    "scene_id": "L2_V3_S3",
                    "start_sec": 48,
                    "end_sec": 66,
                    "visual_type": "CHOICE_TREE",
                    "props": {
                        "table_4_tirages": [
                            {"ordre": True, "repetition": True, "outil": "p-uplet (n^p)"},
                            {"ordre": True, "repetition": False, "outil": "Arrangement (A_n^p)"},
                            {"ordre": False, "repetition": False, "outil": "Combinaison (C_n^p)"},
                            {"ordre": True, "repetition": False, "special": "p=n", "outil": "Permutation (n!)"}
                        ],
                        "sliders": [{"name": "n", "label": "n", "min": 3, "max": 6, "default": 5}]
                    },
                    "narration_fr": "Avant tout calcul, vérifie deux cases : l'ordre compte-t-il ? La répétition est-elle possible ? Le tableau des 4 situations te donne instantanément la bonne formule.",
                    "narration_simple_fr": "Deux questions suffisent : ordre ? répétition ? Et tu choisis n^p, A_n^p, n! ou C_n^p.",
                    "subtitles": [
                        {"t_start": 48, "t_end": 66, "text": "Boussole : Ordre ? Répétition ? -> n^p, A_n^p, n! ou C_n^p."}
                    ]
                },
                {
                    "scene_id": "L2_V3_S4",
                    "start_sec": 66,
                    "end_sec": 80,
                    "visual_type": "LIFE_ANALOGY",
                    "props": {
                        "rule": "Au moins 1 = Total - Aucun (0)",
                        "example": "Au moins 1 fille dans un comité = Tous les comités - Comités sans fille",
                        "sliders": [{"name": "p", "label": "Taille comité p", "min": 2, "max": 4, "default": 3}]
                    },
                    "narration_fr": "Astuce examen : pour compter « au moins 1 », passe par le contraire « aucun » et soustrais du total !",
                    "narration_simple_fr": "« Au moins 1 », c'est toujours : Total moins « Aucun ».",
                    "subtitles": [
                        {"t_start": 66, "t_end": 80, "text": "Réflexe Bac : « Au moins 1 » = Total - « Aucun »."}
                    ]
                }
            ],
            "illusion_thermometer": {
                "question": "On tire simultanément 2 boules dans une urne de 5 boules numérotées. Combien de tirages possibles ?",
                "options": ["25", "20", "10", "7"],
                "correct_index": 2,
                "time_limit_sec": 10,
                "explanation_if_right": "Parfait ! Tirage simultané = combinaison : C_5^2 = (5×4)/2 = 10.",
                "explanation_if_wrong": "« Simultanément » signifie sans ordre ni remise : C_5^2 = (5×4)/2 = 10 (et non A_5^2 = 20)."
            },
            "fallback_analogies": [
                {
                    "mode": "vie_ivoirienne",
                    "title": "Façon 2 : Choisir 2 fruits au marché d'Adjamé",
                    "explanation_fr": "Prendre simultanément une mangue et une banane dans un panier de 4 fruits, c'est exactement la même chose que prendre une banane et une mangue : l'ordre ne change pas ton sac, donc C_4^2 = 6."
                },
                {
                    "mode": "petits_nombres",
                    "title": "Façon 3 : Petits nombres (n=3, p=2) avec {1, 2, 3}",
                    "explanation_fr": "Simultané (C_3^2 = 3) : {1,2}, {1,3}, {2,3}. Sans remise (A_3^2 = 6) : (1,2), (2,1), (1,3), (3,1), (2,3), (3,2). Avec remise (3^2 = 9) : on ajoute (1,1), (2,2), (3,3)."
                }
            ]
        },
        "L5_V1": {
            "node_id": "L5_V1",
            "chapter_id": "L5",
            "title": "Univers Ω & Événements : le code de M. Konan",
            "duration_sec": 68,
            "offline_ready": True,
            "intro_tutor_3lines": [
                "Avant de calculer une probabilité, il faut toujours identifier l'univers Ω : l'ensemble de toutes les issues possibles.",
                "M. Konan a oublié l'ordre des 4 chiffres distincts de son code bancaire : combien de codes existent ?",
                "Voyons comment modéliser une expérience aléatoire, ses événements et leur incompatibilité."
            ],
            "scenes": [
                {
                    "scene_id": "L5_V1_S1",
                    "start_sec": 0,
                    "end_sec": 20,
                    "visual_type": "LIFE_ANALOGY",
                    "props": {
                        "scenario": "M. Konan au guichet automatique (4 chiffres distincts)",
                        "digits": 4,
                        "total_codes": 24,
                        "sliders": [{"name": "n", "label": "Chiffres distincts n", "min": 2, "max": 5, "default": 4}]
                    },
                    "narration_fr": "M. Konan connaît les 4 chiffres distincts de son code bancaire, mais a oublié leur ordre. Comme il tape au hasard, c'est une expérience aléatoire.",
                    "narration_simple_fr": "M. Konan a les 4 bons chiffres mais pas l'ordre : il choisit un code au hasard.",
                    "subtitles": [
                        {"t_start": 0, "t_end": 20, "text": "M. Konan teste un ordre au hasard parmi 4 chiffres distincts."}
                    ]
                },
                {
                    "scene_id": "L5_V1_S2",
                    "start_sec": 20,
                    "end_sec": 42,
                    "visual_type": "ORDER_SLOTS",
                    "props": {
                        "scenario": "Construction de l'univers Ω des codes",
                        "n": 4,
                        "p": 4,
                        "repetition": False,
                        "formula": "Card(Ω) = 4! = 24",
                        "sliders": [{"name": "n", "label": "Nombre de chiffres n", "min": 2, "max": 5, "default": 4}]
                    },
                    "narration_fr": "Chaque issue est une permutation des 4 chiffres. L'univers Ω contient donc 4 factorielle égale 24 codes possibles. Un seul code est le bon : c'est un événement élémentaire.",
                    "narration_simple_fr": "Il y a 4! = 24 codes dans l'univers Ω, et 1 seul bon code.",
                    "subtitles": [
                        {"t_start": 20, "t_end": 32, "text": "Univers Ω : toutes les permutations des 4 chiffres -> Card(Ω) = 24."},
                        {"t_start": 32, "t_end": 42, "text": "Événement élémentaire : un seul résultat favorable sur 24."}
                    ]
                },
                {
                    "scene_id": "L5_V1_S3",
                    "start_sec": 42,
                    "end_sec": 58,
                    "visual_type": "VENN_LAB",
                    "props": {
                        "set_a_label": "A : commence par 2",
                        "set_b_label": "B : commence par 7",
                        "card_u": 24,
                        "card_a": 6,
                        "card_b": 6,
                        "card_inter": 0,
                        "sliders": [{"name": "p", "label": "Intersection", "min": 0, "max": 6, "default": 0}]
                    },
                    "narration_fr": "Deux événements A et B sont incompatibles quand ils ne peuvent pas se réaliser en même temps : leur intersection A inter B est l'ensemble vide.",
                    "narration_simple_fr": "Incompatibles = impossible en même temps, donc A ∩ B = ∅.",
                    "subtitles": [
                        {"t_start": 42, "t_end": 58, "text": "A et B incompatibles ⇔ A ∩ B = ∅ (zéro issue commune)."}
                    ]
                },
                {
                    "scene_id": "L5_V1_S4",
                    "start_sec": 58,
                    "end_sec": 68,
                    "visual_type": "STEP_FORMULA",
                    "props": {
                        "formula_latex": "P(\\text{bon code}) = \\frac{1}{4!} = \\frac{1}{24}",
                        "steps": ["Card(Ω) = 4! = 24", "Card(A) = 1", "P(A) = 1/24"],
                        "sliders": [{"name": "n", "label": "Chiffres n", "min": 2, "max": 5, "default": 4}]
                    },
                    "narration_fr": "M. Konan a donc 1 chance sur 24 de retirer son argent dès le premier essai.",
                    "narration_simple_fr": "Résultat : 1 chance sur 24 au premier essai.",
                    "subtitles": [
                        {"t_start": 58, "t_end": 68, "text": "Probabilité de réussir au 1er essai : 1/24."}
                    ]
                }
            ],
            "illusion_thermometer": {
                "question": "On lance un dé à 6 faces. A = « obtenir un nombre pair » et B = « obtenir un nombre impair ». Que vaut A ∩ B ?",
                "options": ["{2, 4, 6}", "Ω", "∅ (ensemble vide)", "{1, 2}"],
                "correct_index": 2,
                "time_limit_sec": 10,
                "explanation_if_right": "Exact ! Un nombre ne peut pas être pair et impair : A et B sont incompatibles (A ∩ B = ∅).",
                "explanation_if_wrong": "Aucun entier n'est à la fois pair et impair, donc A ∩ B = ∅ : ils sont incompatibles."
            },
            "fallback_analogies": [
                {
                    "mode": "vie_ivoirienne",
                    "title": "Façon 2 : Code Mobile Money à 3 chiffres connus",
                    "explanation_fr": "Si tu connais les 3 chiffres distincts d'un code (ex. 2, 5, 8) mais pas leur ordre, il y a 3! = 6 codes possibles et un seul ouvre le compte : probabilité 1/6."
                },
                {
                    "mode": "petits_nombres",
                    "title": "Façon 3 : Petits nombres (n=3, p=2) — 3 jetons {1, 2, 3}",
                    "explanation_fr": "Les 3! = 6 ordres possibles sont 123, 132, 213, 231, 312, 321. Un seul est le bon code : P = 1/6."
                }
            ]
        },
        "L5_V2": {
            "node_id": "L5_V2",
            "chapter_id": "L5",
            "title": "Probabilité, Réunion & Contraire : la roue à 8 secteurs",
            "duration_sec": 74,
            "offline_ready": True,
            "intro_tutor_3lines": [
                "Une probabilité est toujours un nombre compris entre 0 et 1, et la somme de toutes les issues vaut 1.",
                "Sur une roue de loterie à 8 secteurs, additionner deux événements sans retirer leur chevauchement fausse le résultat.",
                "Découvrons les deux formules clés : P(A ∪ B) et l'événement contraire P(Ā) = 1 - P(A)."
            ],
            "scenes": [
                {
                    "scene_id": "L5_V2_S1",
                    "start_sec": 0,
                    "end_sec": 20,
                    "visual_type": "LIFE_ANALOGY",
                    "props": {
                        "scenario": "Loterie — Roue équilibrée à 8 secteurs numérotés de 1 à 8",
                        "sectors": 8,
                        "sliders": [{"name": "n", "label": "Secteurs n", "min": 4, "max": 12, "default": 8}]
                    },
                    "narration_fr": "Une roue de loterie comporte 8 secteurs égaux numérotés de 1 à 8. Chaque secteur a la probabilité 1/8, et la somme des 8 secteurs vaut 1.",
                    "narration_simple_fr": "Sur 8 secteurs égaux, chaque secteur vaut 1/8 et le total fait 8/8 = 1.",
                    "subtitles": [
                        {"t_start": 0, "t_end": 20, "text": "Roue à 8 secteurs : 0 ≤ P(A) ≤ 1 et P(Ω) = 1."}
                    ]
                },
                {
                    "scene_id": "L5_V2_S2",
                    "start_sec": 20,
                    "end_sec": 44,
                    "visual_type": "VENN_LAB",
                    "props": {
                        "set_a_label": "A (Pair : 2,4,6,8)",
                        "set_b_label": "B (Multiple de 4 : 4,8)",
                        "p_a": 0.33,
                        "p_b": 0.15,
                        "p_inter": 0.09,
                        "sliders": [
                            {"name": "n", "label": "P(A) en %", "min": 10, "max": 50, "default": 33},
                            {"name": "p", "label": "P(A∩B) en %", "min": 0, "max": 20, "default": 9}
                        ]
                    },
                    "narration_fr": "Tout comme pour les cardinaux, la probabilité d'une réunion vaut P(A ∪ B) = P(A) + P(B) - P(A ∩ B). Avec 0,33 + 0,15 - 0,09, on obtient 0,39.",
                    "narration_simple_fr": "On additionne P(A) et P(B), puis on enlève P(A ∩ B) : 0,33 + 0,15 - 0,09 = 0,39.",
                    "subtitles": [
                        {"t_start": 20, "t_end": 32, "text": "Formule clé : P(A ∪ B) = P(A) + P(B) - P(A ∩ B)."},
                        {"t_start": 32, "t_end": 44, "text": "Exemple : 0,33 + 0,15 - 0,09 = 0,39."}
                    ]
                },
                {
                    "scene_id": "L5_V2_S3",
                    "start_sec": 44,
                    "end_sec": 62,
                    "visual_type": "STEP_FORMULA",
                    "props": {
                        "formula_latex": "P(\\overline{A}) = 1 - P(A)",
                        "steps": [
                            "A et Ā sont incompatibles et A ∪ Ā = Ω",
                            "Donc P(A) + P(Ā) = 1",
                            "D'où P(Ā) = 1 - P(A)"
                        ],
                        "sliders": [{"name": "p", "label": "P(A) en %", "min": 5, "max": 95, "default": 25}]
                    },
                    "narration_fr": "L'événement contraire Ā réalise tout ce qui n'est pas dans A. Puisque P(A) + P(Ā) = 1, on calcule instantanément P(Ā) = 1 - P(A).",
                    "narration_simple_fr": "Si P(A) = 0,25, alors le contraire vaut 1 - 0,25 = 0,75.",
                    "subtitles": [
                        {"t_start": 44, "t_end": 62, "text": "Événement contraire : P(Ā) = 1 - P(A)."}
                    ]
                },
                {
                    "scene_id": "L5_V2_S4",
                    "start_sec": 62,
                    "end_sec": 74,
                    "visual_type": "CHOICE_TREE",
                    "props": {
                        "cases": [
                            {"condition": "A ∩ B = ∅ (incompatibles)", "formula": "P(A ∪ B) = P(A) + P(B)"},
                            {"condition": "Cas général", "formula": "P(A ∪ B) = P(A) + P(B) - P(A ∩ B)"}
                        ],
                        "sliders": [{"name": "p", "label": "P(A∩B) %", "min": 0, "max": 20, "default": 6}]
                    },
                    "narration_fr": "Vérifie toujours si ta probabilité reste entre 0 et 1 : si tu trouves plus que 1, tu as oublié de soustraire l'intersection !",
                    "narration_simple_fr": "Une probabilité ne dépasse jamais 1 et n'est jamais négative.",
                    "subtitles": [
                        {"t_start": 62, "t_end": 74, "text": "Contrôle rapide : toujours 0 ≤ P(E) ≤ 1."}
                    ]
                }
            ],
            "illusion_thermometer": {
                "question": "Si P(A) = 0,40, P(B) = 0,30 et P(A ∩ B) = 0,10, que vaut P(A ∪ B) ?",
                "options": ["0,70", "0,60", "0,80", "0,12"],
                "correct_index": 1,
                "time_limit_sec": 10,
                "explanation_if_right": "Exact ! 0,40 + 0,30 - 0,10 = 0,60.",
                "explanation_if_wrong": "N'oublie pas de soustraire P(A ∩ B) : 0,40 + 0,30 - 0,10 = 0,60."
            },
            "fallback_analogies": [
                {
                    "mode": "vie_ivoirienne",
                    "title": "Façon 2 : Pluie ou embouteillage sur le pont HKB",
                    "explanation_fr": "Si la probabilité de pluie est 0,33, celle d'embouteillage 0,15, et celle d'avoir les deux ensemble 0,09, la probabilité d'avoir au moins un des deux est 0,33 + 0,15 - 0,09 = 0,39."
                },
                {
                    "mode": "petits_nombres",
                    "title": "Façon 3 : Petits nombres (roue à n=3 secteurs {1,2,3})",
                    "explanation_fr": "A = {1,2} (P=2/3), B = {2,3} (P=2/3), A∩B = {2} (P=1/3). Alors P(A∪B) = 2/3 + 2/3 - 1/3 = 3/3 = 1 (et non 4/3 !)."
                }
            ]
        },
        "L5_V3": {
            "node_id": "L5_V3",
            "chapter_id": "L5",
            "title": "Équiprobabilité & Combinaisons : la coopérative Zamblé",
            "duration_sec": 82,
            "offline_ready": True,
            "intro_tutor_3lines": [
                "Quand le choix se fait « au hasard », toutes les issues ont la même chance : P(A) = Card(A) / Card(Ω).",
                "Ici, on marie Dénombrement (L2) et Probabilité (L5) sur la coopérative de 10 membres dont le couple Zamblé.",
                "Regarde comme l'événement contraire divise par trois le temps de calcul pour « M. ou Mme Zamblé »."
            ],
            "scenes": [
                {
                    "scene_id": "L5_V3_S1",
                    "start_sec": 0,
                    "end_sec": 22,
                    "visual_type": "URN_SIM",
                    "props": {
                        "scenario": "Coopérative : 7 hommes + 3 femmes = 10 membres, délégation de 4",
                        "n": 10,
                        "p": 4,
                        "card_omega": 210,
                        "sliders": [
                            {"name": "n", "label": "Membres n", "min": 6, "max": 12, "default": 10},
                            {"name": "p", "label": "Délégation p", "min": 2, "max": 5, "default": 4}
                        ]
                    },
                    "narration_fr": "Une coopérative compte 7 hommes et 3 femmes, soit 10 membres. On tire simultanément 4 personnes : Card(Ω) = C_10^4 = 210 délégations équiprobables.",
                    "narration_simple_fr": "On choisit 4 personnes parmi 10 sans ordre : C_10^4 = 210 délégations au total.",
                    "subtitles": [
                        {"t_start": 0, "t_end": 11, "text": "10 membres (7H, 3F), délégation de 4 personnes choisies simultanément."},
                        {"t_start": 11, "t_end": 22, "text": "Card(Ω) = C_10^4 = 210 délégations équiprobables."}
                    ]
                },
                {
                    "scene_id": "L5_V3_S2",
                    "start_sec": 22,
                    "end_sec": 46,
                    "visual_type": "STEP_FORMULA",
                    "props": {
                        "scenario": "Événement A : le couple Zamblé (M. ET Mme) est dans la délégation",
                        "formula_latex": "P(A) = \\frac{C_2^2 \\times C_8^2}{C_{10}^4} = \\frac{1 \\times 28}{210} = \\frac{2}{15}",
                        "steps": [
                            "On impose les 2 membres du couple : C_2^2 = 1",
                            "On complète avec 2 personnes parmi les 8 autres : C_8^2 = 28",
                            "P(A) = 28 / 210 = 2 / 15"
                        ],
                        "sliders": [{"name": "p", "label": "Taille délégation p", "min": 2, "max": 5, "default": 4}]
                    },
                    "narration_fr": "Pour que le couple Zamblé en fasse partie, on prend M. et Mme Zamblé (C_2^2 = 1) puis 2 autres membres parmi les 8 restants (C_8^2 = 28). Donc P(A) = 28/210 = 2/15.",
                    "narration_simple_fr": "Le couple prend 2 places ; il reste 2 places à choisir parmi 8 : C_8^2 = 28, donc 28/210 = 2/15.",
                    "subtitles": [
                        {"t_start": 22, "t_end": 34, "text": "Couple Zamblé inclus : 2 fixes + 2 parmi les 8 autres = C_8^2 = 28."},
                        {"t_start": 34, "t_end": 46, "text": "P(couple Zamblé) = 28 / 210 = 2 / 15."}
                    ]
                },
                {
                    "scene_id": "L5_V3_S3",
                    "start_sec": 46,
                    "end_sec": 68,
                    "visual_type": "STEP_FORMULA",
                    "props": {
                        "scenario": "Événement B : M. OU Mme Zamblé (au moins l'un des deux)",
                        "formula_latex": "P(B) = 1 - \\frac{C_8^4}{C_{10}^4} = 1 - \\frac{70}{210} = \\frac{140}{210} = \\frac{2}{3}",
                        "steps": [
                            "Contraire B̄ : aucun des deux n'est choisi -> C_8^4 = 70",
                            "P(B̄) = 70 / 210 = 1 / 3",
                            "P(B) = 1 - 1/3 = 2/3"
                        ],
                        "sliders": [{"name": "n", "label": "Autres membres", "min": 4, "max": 10, "default": 8}]
                    },
                    "narration_fr": "Pour « M. ou Mme Zamblé », passe par le contraire « aucun des deux » : on choisit les 4 délégués parmi les 8 autres, soit C_8^4 = 70. P(B) = 1 - 70/210 = 2/3.",
                    "narration_simple_fr": "Contraire = aucun des deux = C_8^4 = 70 sur 210 (1/3). Donc au moins un = 1 - 1/3 = 2/3.",
                    "subtitles": [
                        {"t_start": 46, "t_end": 58, "text": "Contraire « ni M. ni Mme » : C_8^4 = 70 -> P(B̄) = 70/210 = 1/3."},
                        {"t_start": 58, "t_end": 68, "text": "Donc P(M. ou Mme Zamblé) = 1 - 1/3 = 2/3."}
                    ]
                },
                {
                    "scene_id": "L5_V3_S4",
                    "start_sec": 68,
                    "end_sec": 82,
                    "visual_type": "LIFE_ANALOGY",
                    "props": {
                        "checklist": [
                            "1. Identifier le type de tirage (ici simultané -> C_n^p)",
                            "2. Calculer Card(Ω)",
                            "3. Calculer Card(A) (ou le contraire)",
                            "4. Simplifier la fraction irréductible"
                        ],
                        "sliders": [{"name": "n", "label": "n", "min": 5, "max": 12, "default": 10}]
                    },
                    "narration_fr": "En 4 étapes propres, tout exercice de probabilité avec tirage devient mécanique. Pense toujours à simplifier ta fraction !",
                    "narration_simple_fr": "Type de tirage, Card(Ω), Card(A), puis fraction simplifiée : c'est gagné.",
                    "subtitles": [
                        {"t_start": 68, "t_end": 82, "text": "Méthode en 4 étapes : Tirage -> Card(Ω) -> Card(A) -> Fraction réduite."}
                    ]
                }
            ],
            "illusion_thermometer": {
                "question": "Dans un groupe de 5 élèves (dont Aya), on tire simultanément 2 délégués. Quelle est la probabilité qu'Aya soit choisie ?",
                "options": ["1/5", "2/5", "1/10", "3/5"],
                "correct_index": 1,
                "time_limit_sec": 10,
                "explanation_if_right": "Bravo ! Card(Ω)=C_5^2=10 et avec Aya fixée il y a C_4^1=4 paires, donc 4/10 = 2/5.",
                "explanation_if_wrong": "Card(Ω) = C_5^2 = 10 ; les paires contenant Aya sont C_4^1 = 4, donc P = 4/10 = 2/5."
            },
            "fallback_analogies": [
                {
                    "mode": "vie_ivoirienne",
                    "title": "Façon 2 : Équipe de 4 joueurs tirée au sort dans le quartier",
                    "explanation_fr": "Parmi 10 amis dont deux frères jumeaux, former une équipe de 4 qui contient les deux jumeaux laisse seulement 2 places pour les 8 autres : C_8^2 = 28 équipes sur C_10^4 = 210, soit 2/15."
                },
                {
                    "mode": "petits_nombres",
                    "title": "Façon 3 : Petits nombres (n=3, p=2) — 3 personnes {M, F, K}",
                    "explanation_fr": "On choisit 2 personnes parmi {M, F, K} : les 3 paires sont {M,F}, {M,K}, {F,K}. Probabilité du couple {M,F} = 1/3 ; probabilité de M ou F = 3/3 = 1."
                }
            ]
        },
    }


def build_exercises() -> list[dict[str, Any]]:
    """8 exercices TD complets issus des cours officiels L2 (Dénombrement) & L5 (Probabilité)."""
    return [
        {
            "id": "EX_L2_01",
            "chapter_id": "L2",
            "node_id": "L2_V1",
            "title": "OISSU — Élèves ne pratiquant aucun sport",
            "difficulty": 1,
            "source_ref": "MENA / DPFC — Mon École à la Maison, L2 Dénombrement (Situation d'apprentissage OISSU)",
            "statement_fr": (
                "Dans le cadre des compétitions de l'OISSU, sur les 25 élèves d'une classe de 1ère D, "
                "15 jouent au Handball, 10 jouent au Basketball et 5 pratiquent les deux sports. "
                "Détermine le nombre d'élèves qui ne pratiquent aucun de ces deux sports."
            ),
            "expected_answer": "5",
            "accepted_forms": ["5", "5 élèves"],
            "sympy_spec": {
                "type": "scalar",
                "expression": "25 - (15 + 10 - 5)",
                "expected_exact": "5",
            },
            "buggy_rules": [
                {
                    "wrong_value": "0",
                    "error_code": "ERR_DOUBLE_COUNT_UNION",
                    "diagnosis_fr": "L'élève a fait 15 + 10 = 25 sans soustraire l'intersection (5), trouvant 25 - 25 = 0.",
                    "root_cause_node_id": "L2_V1",
                    "socratic_hints": [
                        "Quand tu additionnes 15 et 10, combien de fois les 5 élèves qui font les deux sports sont-ils comptés ?",
                        "Applique la formule du cardinal de la réunion : Card(H ∪ B) = Card(H) + Card(B) - Card(H ∩ B).",
                        "Une fois que tu as trouvé Card(H ∪ B), soustrais ce nombre de l'effectif total de 25 élèves."
                    ],
                },
                {
                    "wrong_value": "20",
                    "error_code": "ERR_FORGOT_COMPLEMENT",
                    "diagnosis_fr": "L'élève a calculé Card(H ∪ B) = 20 mais oublié de passer au complémentaire.",
                    "root_cause_node_id": "L2_V1",
                    "socratic_hints": [
                        "Relis bien la question : 20 représente-t-il ceux qui font du sport ou ceux qui n'en font aucun ?",
                        "Si 20 élèves sur 25 pratiquent au moins un sport, comment trouve-t-on ceux qui restent ?",
                        "Calcule le complémentaire dans la classe : Card(E) - Card(H ∪ B)."
                    ],
                },
            ],
            "protege_challenge": {
                "classmate_claim_fr": "Mon camarade affirme : « 15 + 10 = 25, donc tous les élèves font au moins un sport et il reste 0 élève sans maillot ! » Réfute son erreur en une phrase.",
                "key_concepts_to_refute": ["double comptage", "intersection", "5 élèves"],
                "ideal_refutation_fr": "En faisant 15 + 10, on compte deux fois les 5 élèves qui pratiquent les deux sports : il n'y a que 20 sportifs, donc 5 élèves ne pratiquent aucun sport.",
            },
        },
        {
            "id": "EX_L2_02",
            "chapter_id": "L2",
            "node_id": "L2_V2",
            "title": "Parking de 5 places pour 3 voitures",
            "difficulty": 1,
            "source_ref": "MENA / DPFC — Mon École à la Maison, L2 Dénombrement (Arrangements)",
            "statement_fr": (
                "Un parking comprend 5 places numérotées disponibles. "
                "De combien de façons différentes 3 voitures distinctes peuvent-elles s'y garer ?"
            ),
            "expected_answer": "60",
            "accepted_forms": ["60", "60 façons", "A(5,3)=60"],
            "sympy_spec": {
                "type": "scalar",
                "expression": "factorial(5) / factorial(5 - 3)",
                "expected_exact": "60",
            },
            "buggy_rules": [
                {
                    "wrong_value": "125",
                    "error_code": "ERR_REPETITION_ALLOWED",
                    "diagnosis_fr": "L'élève a utilisé un p-uplet 5^3 = 125 au lieu d'un arrangement sans répétition.",
                    "root_cause_node_id": "L2_V2",
                    "socratic_hints": [
                        "Deux voitures différentes peuvent-elles se garer sur la même place au même moment ?",
                        "Quand la 1re voiture choisit une des 5 places, combien de places restent libres pour la 2e voiture ?",
                        "Multiplie le nombre de choix successifs décroissants pour les 3 voitures (arrangement A_5^3)."
                    ],
                },
                {
                    "wrong_value": "10",
                    "error_code": "ERR_ORDER_IGNORED",
                    "diagnosis_fr": "L'élève a calculé C_5^3 = 10 en oubliant que les 3 voitures sont distinctes (l'ordre compte).",
                    "root_cause_node_id": "L2_V2",
                    "socratic_hints": [
                        "Si la voiture rouge est en place 1 et la bleue en place 2, est-ce la même disposition que l'inverse ?",
                        "L'ordre d'attribution des places aux 3 voitures distinctes compte-t-il ?",
                        "Utilise un arrangement A_5^3 plutôt qu'une combinaison C_5^3."
                    ],
                },
            ],
            "protege_challenge": {
                "classmate_claim_fr": "Un camarade dit : « Chaque voiture a 5 places possibles, donc c'est 5 × 5 × 5 = 125 façons. » Corrige-le en une phrase.",
                "key_concepts_to_refute": ["sans répétition", "place occupée", "arrangement"],
                "ideal_refutation_fr": "Une place occupée n'est plus disponible pour la voiture suivante : il faut un arrangement sans répétition A_5^3 = 5 × 4 × 3 = 60.",
            },
        },
        {
            "id": "EX_L2_03",
            "chapter_id": "L2",
            "node_id": "L2_V3",
            "title": "Urne de 5 boules — Tirage simultané",
            "difficulty": 1,
            "source_ref": "MENA / DPFC — Mon École à la Maison, L2 Dénombrement (Combinaisons)",
            "statement_fr": (
                "Une urne contient 5 boules indiscernables au toucher numérotées de 1 à 5. "
                "On tire simultanément 3 boules de cette urne. Combien y a-t-il de tirages possibles ?"
            ),
            "expected_answer": "10",
            "accepted_forms": ["10", "10 tirages", "C(5,3)=10"],
            "sympy_spec": {
                "type": "scalar",
                "expression": "binomial(5, 3)",
                "expected_exact": "10",
            },
            "buggy_rules": [
                {
                    "wrong_value": "60",
                    "error_code": "CONFUSION_ORDRE",
                    "diagnosis_fr": "L'élève a utilisé l'arrangement A_5^3 = 60 au lieu de la combinaison C_5^3 = 10 pour un tirage simultané.",
                    "root_cause_node_id": "L2_V3",
                    "socratic_hints": [
                        "Que signifie le mot « simultanément » : l'ordre dans lequel on prend les 3 boules change-t-il le tirage ?",
                        "Si l'ordre ne compte pas, combien de façons différentes d'ordonner un même trio {1, 2, 3} ont été comptées dans A_5^3 ?",
                        "Divise l'arrangement A_5^3 par 3! (= 6) pour passer à la combinaison C_5^3."
                    ],
                },
                {
                    "wrong_value": "125",
                    "error_code": "OUBLI_REMISE",
                    "diagnosis_fr": "L'élève a calculé le 3-uplet 5^3 = 125 en autorisant ordre et répétition.",
                    "root_cause_node_id": "L2_V2",
                    "socratic_hints": [
                        "En tirant 3 boules d'un coup, peut-on tirer plusieurs fois la même boule ?",
                        "L'ordre d'apparition des 3 boules existe-t-il dans un tirage simultané ?",
                        "Sans ordre et sans répétition, utilise la formule des combinaisons C_5^3."
                    ],
                },
            ],
            "protege_challenge": {
                "classmate_claim_fr": "Un camarade écrit : « 5 choix pour la première boule, 4 pour la deuxième et 3 pour la troisième, donc 5 × 4 × 3 = 60 tirages simultanés. » Réfute-le en une phrase.",
                "key_concepts_to_refute": ["simultané", "ordre ne compte pas", "diviser par 2!"],
                "ideal_refutation_fr": "Dans un tirage simultané l'ordre n'existe pas, donc 5 × 4 × 3 = 60 compte chaque trio 3! = 6 fois : il faut diviser par 6 pour obtenir C_5^3 = 10.",
            },
        },
        {
            "id": "EX_L2_04",
            "chapter_id": "L2",
            "node_id": "L2_V3",
            "title": "Kermesse des 4 cartons — Comparaison des 3 tirages",
            "difficulty": 2,
            "source_ref": "MENA / DPFC — Mon École à la Maison, L2 Dénombrement (Situation d'évaluation Kermesse)",
            "statement_fr": (
                "Lors d'une kermesse, une urne contient 4 cartons numérotés de 1 à 4 et on tire 2 cartons. "
                "Le nombre de résultats possibles correspond au nombre de tee-shirts gagnés. "
                "Calcule ce nombre pour chacun des trois tirages : (1) simultané, "
                "(2) successif sans remise, (3) successif avec remise. "
                "Donne ta réponse sous la forme : a / b / c."
            ),
            "expected_answer": "6 / 12 / 16",
            "accepted_forms": ["6 / 12 / 16", "6/12/16", "6, 12, 16", "(6, 12, 16)"],
            "sympy_spec": {
                "type": "tuple",
                "expressions": [
                    "binomial(4, 2)",
                    "factorial(4) / factorial(4 - 2)",
                    "4**2",
                ],
                "expected_exact": ["6", "12", "16"],
            },
            "buggy_rules": [
                {
                    "wrong_value": "12 / 6 / 16",
                    "error_code": "ERR_SWAP_COMB_ARR",
                    "diagnosis_fr": "L'élève a inversé combinaison (simultané) et arrangement (successif sans remise).",
                    "root_cause_node_id": "L2_V3",
                    "socratic_hints": [
                        "Entre « simultané » et « successif sans remise », lequel tient compte de l'ordre ?",
                        "Quand l'ordre compte, obtient-on plus ou moins de résultats que lorsqu'il ne compte pas ?",
                        "Vérifie : C_4^2 correspond au tirage 1 (simultané) et A_4^2 au tirage 2 (successif sans remise)."
                    ],
                },
                {
                    "wrong_value": "6 / 12 / 8",
                    "error_code": "ERR_ADD_INSTEAD_OF_POWER",
                    "diagnosis_fr": "L'élève a fait 4 × 2 = 8 au lieu de 4^2 = 16 pour le tirage avec remise.",
                    "root_cause_node_id": "L2_V2",
                    "socratic_hints": [
                        "Pour le tirage avec remise, combien de choix as-tu pour le 1er carton ? Et pour le 2e carton ?",
                        "Par le principe multiplicatif (produit cartésien), doit-on multiplier 4 par 2 ou 4 par 4 ?",
                        "Un 2-uplet dans un ensemble à 4 éléments a pour cardinal n^p = 4^2."
                    ],
                },
            ],
            "protege_challenge": {
                "classmate_claim_fr": "Un camarade conseille : « Choisis le tirage simultané, on prend 2 cartons d'un coup donc on gagne plus de tee-shirts ! » Réfute-le en une phrase.",
                "key_concepts_to_refute": ["simultané", "ordre", "remise", "16 > 12 > 6"],
                "ideal_refutation_fr": "Le tirage simultané supprime l'ordre et les doublons (C_4^2 = 6), alors que le tirage successif avec remise les conserve tous et donne 4^2 = 16 tee-shirts.",
            },
        },
        {
            "id": "EX_L5_01",
            "chapter_id": "L5",
            "node_id": "L5_V1",
            "title": "M. Konan — Code bancaire à 4 chiffres distincts",
            "difficulty": 1,
            "source_ref": "MENA / DPFC — Mon École à la Maison, L5 Probabilité (Situation d'apprentissage M. Konan)",
            "statement_fr": (
                "M. Konan a oublié le code secret de son compte bancaire. Son épouse lui rappelle "
                "les 4 chiffres distincts qui le composent, mais sans leur ordre. "
                "Il compose un code au hasard avec ces 4 chiffres. "
                "Quelle est la probabilité qu'il trouve le bon code au premier essai ?"
            ),
            "expected_answer": "1/24",
            "accepted_forms": ["1/24"],
            "sympy_spec": {
                "type": "rational",
                "expression": "Rational(1, factorial(4))",
                "expected_exact": "1/24",
            },
            "buggy_rules": [
                {
                    "wrong_value": "1/256",
                    "error_code": "ERR_REPETITION_IN_PERMUTATION",
                    "diagnosis_fr": "L'élève a calculé Card(Ω) = 4^4 = 256 au lieu de 4! = 24.",
                    "root_cause_node_id": "L2_V2",
                    "socratic_hints": [
                        "Les 4 chiffres du code sont-ils distincts ou peut-on réutiliser le même chiffre plusieurs fois ?",
                        "Pour ranger 4 chiffres tous différents sur 4 positions, quel outil de dénombrement utilise-t-on ?",
                        "Calcule le nombre de permutations de 4 éléments : 4! = 4 × 3 × 2 × 1."
                    ],
                },
                {
                    "wrong_value": "1/16",
                    "error_code": "ERR_WRONG_OMEGA_4X4",
                    "diagnosis_fr": "L'élève a estimé Card(Ω) = 4 × 4 = 16 au lieu de 4! = 24.",
                    "root_cause_node_id": "L2_V2",
                    "socratic_hints": [
                        "Une fois le 1er chiffre posé (4 choix), combien de choix reste-t-il pour le 2e, le 3e puis le 4e chiffre ?",
                        "Écris le produit complet des choix : 4 × 3 × 2 × 1.",
                        "Il y a 1 seul bon code parmi Card(Ω) issues équiprobables."
                    ],
                },
            ],
            "protege_challenge": {
                "classmate_claim_fr": "Un camarade affirme : « Comme il y a 4 chiffres, M. Konan a 1 chance sur 4 de trouver le bon code. » Réfute-le en une phrase.",
                "key_concepts_to_refute": ["permutations", "4! = 24", "ordres possibles"],
                "ideal_refutation_fr": "Il faut ordonner les 4 chiffres distincts, ce qui donne 4! = 24 codes possibles et non 4, donc la probabilité est 1/24.",
            },
        },
        {
            "id": "EX_L5_02",
            "chapter_id": "L5",
            "node_id": "L5_V2",
            "title": "Probabilité de la réunion P(A ∪ B)",
            "difficulty": 1,
            "source_ref": "MENA / DPFC — Mon École à la Maison, L5 Probabilité (Propriétés d'une probabilité)",
            "statement_fr": (
                "Soient A et B deux événements d'un univers Ω tels que "
                "P(A) = 0,33, P(B) = 0,15 et P(A ∩ B) = 0,09. "
                "Calcule la probabilité P(A ∪ B)."
            ),
            "expected_answer": "0.39",
            "accepted_forms": ["0.39", "0,39", "39/100"],
            "sympy_spec": {
                "type": "rational",
                "expression": "Rational(33, 100) + Rational(15, 100) - Rational(9, 100)",
                "expected_exact": "39/100",
            },
            "buggy_rules": [
                {
                    "wrong_value": "0.48",
                    "error_code": "DOUBLE_COMPTAGE_INTERSECTION",
                    "diagnosis_fr": "L'élève a additionné 0,33 + 0,15 = 0,48 en oubliant de soustraire P(A ∩ B) = 0,09.",
                    "root_cause_node_id": "L5_V2",
                    "socratic_hints": [
                        "Les événements A et B sont-ils incompatibles ici ? Regarde la valeur de P(A ∩ B).",
                        "Quelle est la formule générale de P(A ∪ B) quand P(A ∩ B) ≠ 0 ?",
                        "Retire P(A ∩ B) = 0,09 de la somme P(A) + P(B)."
                    ],
                },
                {
                    "wrong_value": "0.57",
                    "error_code": "DOUBLE_COMPTAGE_INTERSECTION",
                    "diagnosis_fr": "L'élève a ajouté P(A ∩ B) au lieu de la soustraire (0,33 + 0,15 + 0,09 = 0,57).",
                    "root_cause_node_id": "L2_V1",
                    "socratic_hints": [
                        "L'intersection A ∩ B est déjà contenue à la fois dans A et dans B : faut-il l'ajouter ou la retrancher ?",
                        "Vérifie le signe devant P(A ∩ B) dans P(A ∪ B) = P(A) + P(B) - P(A ∩ B).",
                        "Recalcule en soustrayant 0,09."
                    ],
                },
            ],
            "protege_challenge": {
                "classmate_claim_fr": "Un camarade dit : « Pour la réunion, on additionne toujours les deux probabilités : 0,33 + 0,15 = 0,48. » Réfute-le en une phrase.",
                "key_concepts_to_refute": ["incompatibles", "P(A ∩ B)", "double comptage"],
                "ideal_refutation_fr": "On n'additionne directement que si A et B sont incompatibles ; ici P(A ∩ B) = 0,09 ≠ 0, donc il faut soustraire 0,09 pour obtenir 0,39.",
            },
        },
        {
            "id": "EX_L5_03",
            "chapter_id": "L5",
            "node_id": "L5_V3",
            "title": "Coopérative — Probabilité que le couple Zamblé soit choisi",
            "difficulty": 2,
            "source_ref": "MENA / DPFC — Mon École à la Maison, L5 Probabilité (Exercice Coopérative Zamblé)",
            "statement_fr": (
                "Une coopérative comprend 7 hommes et 3 femmes, parmi lesquels figure le couple Zamblé "
                "(M. Zamblé et Mme Zamblé). On choisit au hasard et simultanément une délégation de 4 personnes. "
                "Calcule la probabilité (sous forme de fraction irréductible) que le couple Zamblé fasse partie de la délégation."
            ),
            "expected_answer": "2/15",
            "accepted_forms": ["2/15", "28/210"],
            "sympy_spec": {
                "type": "rational",
                "expression": "(binomial(2, 2) * binomial(8, 2)) / binomial(10, 4)",
                "expected_exact": "2/15",
            },
            "buggy_rules": [
                {
                    "wrong_value": "2/10",
                    "error_code": "ERR_SIMPLE_RATIO_2_10",
                    "diagnosis_fr": "L'élève a fait 2/10 = 1/5 sans dénombrer les délégations de 4 personnes.",
                    "root_cause_node_id": "L5_V3",
                    "socratic_hints": [
                        "Combien y a-t-il de délégations possibles de 4 personnes choisies simultanément parmi 10 ?",
                        "Si M. et Mme Zamblé occupent déjà 2 places sur les 4, combien de personnes reste-t-il à choisir et parmi combien ?",
                        "Calcule le quotient (C_2^2 × C_8^2) / C_10^4 puis simplifie la fraction."
                    ],
                },
                {
                    "wrong_value": "1/210",
                    "error_code": "ERR_FORGOT_REMAINING_2",
                    "diagnosis_fr": "L'élève a compté seulement 1 cas favorable (le couple seul) sans choisir les 2 autres membres.",
                    "root_cause_node_id": "L2_V3",
                    "socratic_hints": [
                        "La délégation compte 4 personnes : une fois le couple Zamblé inclus, est-elle déjà complète ?",
                        "De combien de façons peut-on choisir les 2 autres délégués parmi les 8 membres restants ?",
                        "Multiplie par C_8^2 avant de diviser par Card(Ω) = C_10^4."
                    ],
                },
            ],
            "protege_challenge": {
                "classmate_claim_fr": "Un camarade dit : « Le couple Zamblé est fixé, donc il y a 1 seule délégation favorable sur 210, soit 1/210. » Réfute-le en une phrase.",
                "key_concepts_to_refute": ["compléter la délégation", "C_8^2 = 28", "4 personnes"],
                "ideal_refutation_fr": "Une délégation comporte 4 personnes : après avoir fixé le couple Zamblé, il y a encore C_8^2 = 28 façons de choisir les 2 autres membres, donc P = 28/210 = 2/15.",
            },
        },
        {
            "id": "EX_L5_04",
            "chapter_id": "L5",
            "node_id": "L5_V3",
            "title": "Coopérative — Probabilité que M. ou Mme Zamblé soit choisi",
            "difficulty": 3,
            "source_ref": "MENA / DPFC — Mon École à la Maison, L5 Probabilité (Exercice Coopérative Zamblé, Q3)",
            "statement_fr": (
                "Dans la même coopérative (7 hommes et 3 femmes, délégation de 4 personnes choisies "
                "au hasard et simultanément), calcule la probabilité (sous forme de fraction irréductible) "
                "que M. Zamblé ou Mme Zamblé (au moins l'un des deux) fasse partie de la délégation."
            ),
            "expected_answer": "2/3",
            "accepted_forms": ["2/3", "140/210"],
            "sympy_spec": {
                "type": "rational",
                "expression": "1 - binomial(8, 4) / binomial(10, 4)",
                "expected_exact": "2/3",
            },
            "buggy_rules": [
                {
                    "wrong_value": "1/3",
                    "error_code": "ERR_RETURNED_COMPLEMENT",
                    "diagnosis_fr": "L'élève a calculé P(contraire) = C_8^4 / C_10^4 = 70/210 = 1/3 sans faire 1 - P(contraire).",
                    "root_cause_node_id": "L5_V2",
                    "socratic_hints": [
                        "Que représente exactement le rapport C_8^4 / C_10^4 = 1/3 ?",
                        "Si 1/3 est la probabilité qu'AUCUN des deux ne soit choisi, comment obtenir « au moins un » ?",
                        "Applique la formule de l'événement contraire : P(B) = 1 - P(B̄)."
                    ],
                },
                {
                    "wrong_value": "8/15",
                    "error_code": "ERR_EXCLUSIVE_OR",
                    "diagnosis_fr": "L'élève a exclu le cas où M. ET Mme sont tous les deux choisis (112/210 = 8/15).",
                    "root_cause_node_id": "L5_V1",
                    "socratic_hints": [
                        "En mathématiques, le mot « ou » inclut-il le cas où les deux sont présents ensemble ?",
                        "Ajoute les 28 délégations où le couple est ensemble, ou passe plus simplement par le contraire « aucun des deux ».",
                        "Calcule 1 - C_8^4 / C_10^4."
                    ],
                },
            ],
            "protege_challenge": {
                "classmate_claim_fr": "Un camarade affirme : « M. ou Mme Zamblé veut dire exactement l'un des deux, pas les deux ensemble, donc 112/210 = 8/15. » Réfute-le en une phrase.",
                "key_concepts_to_refute": ["ou inclusif", "au moins un", "contraire C_8^4"],
                "ideal_refutation_fr": "En mathématiques, « M. ou Mme » est inclusif (« au moins l'un des deux »), donc son contraire est « aucun des deux » (70/210 = 1/3), ce qui donne 1 - 1/3 = 2/3.",
            },
        },
    ]


def verify_exercise_with_sympy(ex: dict[str, Any]) -> tuple[bool, str]:
    """Vérifie symboliquement un exercice avec SymPy ET math/Fraction."""
    spec = ex["sympy_spec"]
    sympy_ns = {
        "binomial": sp.binomial,
        "factorial": sp.factorial,
        "Rational": sp.Rational,
    }

    if spec["type"] == "scalar":
        val = sp.sympify(spec["expression"], locals=sympy_ns)
        expected = sp.sympify(spec["expected_exact"])
        assert sp.simplify(val - expected) == 0, f"{ex['id']}: {val} != {expected}"
        assert str(val) == ex["expected_answer"], f"{ex['id']}: str mismatch"
        return True, f"{ex['id']} ({ex['title']}): {spec['expression']} == {val}"

    if spec["type"] == "rational":
        val = sp.nsimplify(sp.sympify(spec["expression"], locals=sympy_ns))
        expected = sp.Rational(spec["expected_exact"])
        assert sp.simplify(val - expected) == 0, f"{ex['id']}: {val} != {expected}"
        frac = Fraction(int(val.p), int(val.q))
        # Accept decimal string (e.g., "0.39") or reduced fraction (e.g., "2/15")
        exp_str = ex["expected_answer"]
        if "/" in exp_str:
            assert f"{frac.numerator}/{frac.denominator}" == exp_str
        else:
            assert Fraction(exp_str) == frac
        return True, f"{ex['id']} ({ex['title']}): {spec['expression']} == {val} ({exp_str})"

    if spec["type"] == "tuple":
        vals = [sp.sympify(expr, locals=sympy_ns) for expr in spec["expressions"]]
        expected_list = [sp.sympify(x) for x in spec["expected_exact"]]
        for v, e in zip(vals, expected_list):
            assert sp.simplify(v - e) == 0, f"{ex['id']}: {v} != {e}"
        joined = " / ".join(str(v) for v in vals)
        assert joined == ex["expected_answer"], f"{ex['id']}: {joined} != {ex['expected_answer']}"
        return True, f"{ex['id']} ({ex['title']}): {joined}"

    raise ValueError(f"Unsupported sympy_spec type: {spec['type']}")


def cross_check_stdlib_math() -> None:
    """Double vérification indépendante avec math.comb, math.perm et Fraction."""
    assert 25 - (15 + 10 - 5) == 5
    assert math.perm(5, 3) == 60
    assert math.comb(5, 3) == 10
    assert (math.comb(4, 2), math.perm(4, 2), 4**2) == (6, 12, 16)
    assert Fraction(1, math.factorial(4)) == Fraction(1, 24)
    assert Fraction("0.33") + Fraction("0.15") - Fraction("0.09") == Fraction("0.39")
    assert Fraction(math.comb(2, 2) * math.comb(8, 2), math.comb(10, 4)) == Fraction(2, 15)
    assert 1 - Fraction(math.comb(8, 4), math.comb(10, 4)) == Fraction(2, 3)


def build_synthetic_class_80(seed: int = 42) -> dict[str, Any]:
    """Génère 80 profils anonymisés reproductibles (seed=42, zéro PII, is_synthetic=true)."""
    rng = random.Random(seed)
    nodes = ["L2_V1", "L2_V2", "L2_V3", "L5_V1", "L5_V2", "L5_V3"]
    prereqs = {
        "L2_V1": [],
        "L2_V2": ["L2_V1"],
        "L2_V3": ["L2_V1", "L2_V2"],
        "L5_V1": ["L2_V1", "L2_V2"],
        "L5_V2": ["L5_V1", "L2_V1"],
        "L5_V3": ["L5_V2", "L2_V3"],
    }

    students: list[dict[str, Any]] = []
    for idx in range(1, 81):
        student_id = f"SYNTHETIC_STUDENT_{idx:03d}"
        zone = "urbain" if idx <= 44 else "rural"  # 55% urbain, 45% rural

        # Profil pédagogique simulé (dont ~15 % à risque élevé de décrochage)
        if idx % 7 == 0:
            archetype = "at_risk_dropout"
            base_ability = rng.uniform(0.18, 0.36)
        elif idx % 3 == 0:
            archetype = "solid"
            base_ability = rng.uniform(0.68, 0.90)
        else:
            archetype = "progressing"
            base_ability = rng.uniform(0.42, 0.68)

        # Léger effet d'accès ressources hors-ligne en zone rurale (neutralisé par Sankofa)
        if zone == "rural":
            base_ability = max(0.15, base_ability - rng.uniform(0.0, 0.06))

        bkt_state: dict[str, dict[str, float]] = {}
        weakest_node = "L2_V1"
        weakest_p = 1.0

        for node in nodes:
            if prereqs[node]:
                parent_avg = sum(bkt_state[p]["p_mastery"] for p in prereqs[node]) / len(prereqs[node])
                target_p = min(0.96, max(0.08, 0.55 * parent_avg + 0.45 * base_ability + rng.uniform(-0.08, 0.08)))
            else:
                target_p = min(0.96, max(0.10, base_ability + rng.uniform(-0.06, 0.08)))

            total_obs = rng.randint(6, 16)
            alpha = round(max(1.0, target_p * total_obs), 2)
            beta = round(max(1.0, (1.0 - target_p) * total_obs), 2)
            p_mastery = round(alpha / (alpha + beta), 4)

            bkt_state[node] = {"alpha": alpha, "beta": beta, "p_mastery": p_mastery}
            if p_mastery < weakest_p:
                weakest_p = p_mastery
                weakest_node = node

        mean_mastery = round(sum(v["p_mastery"] for v in bkt_state.values()) / len(nodes), 4)
        sessions_last_14d = rng.randint(0, 2) if archetype == "at_risk_dropout" else rng.randint(3, 12)

        if mean_mastery < 0.38 or sessions_last_14d <= 1:
            dropout_risk = "high"
            risk_signals = ["faible_maitrise_prerequis", "inactivite_recente"] if sessions_last_14d <= 1 else ["faible_maitrise_prerequis"]
        elif mean_mastery < 0.58:
            dropout_risk = "medium"
            risk_signals = ["fragilite_combinaisons_equiprobabilite"]
        else:
            dropout_risk = "low"
            risk_signals = []

        students.append(
            {
                "student_id": student_id,
                "is_synthetic": True,
                "classe": "1ère D",
                "zone": zone,
                "archetype": archetype,
                "sessions_last_14d": sessions_last_14d,
                "mean_mastery": mean_mastery,
                "dropout_risk": dropout_risk,
                "risk_signals": risk_signals,
                "recommended_remediation_node": weakest_node,
                "bkt_vectors": bkt_state,
            }
        )

    risk_counts = {
        "high": sum(1 for s in students if s["dropout_risk"] == "high"),
        "medium": sum(1 for s in students if s["dropout_risk"] == "medium"),
        "low": sum(1 for s in students if s["dropout_risk"] == "low"),
    }
    zone_counts = {
        "urbain": sum(1 for s in students if s["zone"] == "urbain"),
        "rural": sum(1 for s in students if s["zone"] == "rural"),
    }

    return {
        "metadata": {
            "dataset_name": "Sankofa Study 1ère D — Classe Synthétique 80 Élèves",
            "is_synthetic": True,
            "seed": seed,
            "student_count": len(students),
            "pii_policy": "STRICT_ZERO_PII_MINORS_PROTECTED",
            "zone_distribution": zone_counts,
            "dropout_risk_distribution": risk_counts,
        },
        "students": students,
    }


def validate_all(curriculum: dict[str, Any], synthetic_class: dict[str, Any]) -> None:
    """Exécute toutes les assertions strictes demandées pour la Tâche 1."""
    print("=== VALIDATION DU CORPUS SANKOFA STUDY (1ère D) ===")

    # 1. Chapitres
    chapters = curriculum["chapters"]
    expected_ids = ["L1", "L2", "L3", "L4", "L5", "L6", "L7", "L8", "L9", "L10", "L11", "L12", "L13", "L15"]
    actual_ids = [c["id"] for c in chapters]
    assert len(chapters) == 14, f"Attendu 14 chapitres, obtenu {len(chapters)}"
    assert actual_ids == expected_ids, f"IDs chapitres inattendus: {actual_ids}"
    active_ids = [c["id"] for c in chapters if c["status"] == "active"]
    preview_ids = [c["id"] for c in chapters if c["status"] == "preview"]
    assert active_ids == ["L2", "L5"], f"Chapitres actifs attendus ['L2', 'L5'], obtenu {active_ids}"
    assert len(preview_ids) == 12
    for c in chapters:
        assert c["source_officielle"] == OFFICIAL_SOURCE
        assert c["validation_status"] == "VALIDATED_BY_TEACHER"
    print(f"[OK] 14 chapitres officiels vérifiés ({', '.join(actual_ids)}) | actifs={active_ids} | preview={len(preview_ids)}")

    # 2. Graphe causal (6 nœuds + acyclicité)
    graph_nodes = {n["id"]: n["prerequisites"] for n in curriculum["causal_graph"]["nodes"]}
    assert list(graph_nodes.keys()) == ["L2_V1", "L2_V2", "L2_V3", "L5_V1", "L5_V2", "L5_V3"]
    assert graph_nodes["L2_V1"] == []
    assert graph_nodes["L2_V2"] == ["L2_V1"]
    assert graph_nodes["L2_V3"] == ["L2_V1", "L2_V2"]
    assert graph_nodes["L5_V1"] == ["L2_V1", "L2_V2"]
    assert graph_nodes["L5_V2"] == ["L5_V1", "L2_V1"]
    assert graph_nodes["L5_V3"] == ["L5_V2", "L2_V3"]
    print(f"[OK] Graphe Causal-BKT vérifié : {len(graph_nodes)} nœuds, {len(curriculum['causal_graph']['edges'])} arêtes")

    # 3. Capsules vidéo interactives (< 15 Ko chacune)
    capsules = curriculum["motion_capsules"]
    assert set(capsules.keys()) == set(graph_nodes.keys())
    print("\n--- Tailles des 6 capsules interactives (limite stricte < 15 Ko = 15 360 octets) ---")
    for node_id, cap in capsules.items():
        cap_bytes = len(json.dumps(cap, ensure_ascii=False).encode("utf-8"))
        assert cap_bytes < MAX_CAPSULE_BYTES, f"Capsule {node_id} trop lourde: {cap_bytes} octets"
        assert 60 <= cap["duration_sec"] <= 85, f"Durée hors [60,85] pour {node_id}: {cap['duration_sec']}"
        assert 1 <= len(cap["intro_tutor_3lines"]) <= 3
        assert len(cap["fallback_analogies"]) == 2
        assert cap["illusion_thermometer"]["time_limit_sec"] == 10
        for scene in cap["scenes"]:
            assert scene["visual_type"] in ALLOWED_VISUAL_TYPES, f"Template interdit: {scene['visual_type']}"
            assert scene["narration_fr"] and scene["narration_simple_fr"] and scene["subtitles"]
        print(f"  [OK] {node_id} : {cap_bytes:,} octets ({cap_bytes / 1024:.2f} Ko) | {cap['duration_sec']}s | {len(cap['scenes'])} scènes")

    # 4. Exercices TD (100 % vérifiés par SymPy + stdlib math/Fraction)
    cross_check_stdlib_math()
    exercises = curriculum["exercises"]
    assert len(exercises) == 8, f"Attendu 8 exercices, obtenu {len(exercises)}"
    print("\n--- Vérification mathématique exacte (SymPy + math/Fraction) des 8 exercices TD ---")
    for ex in exercises:
        ok, report = verify_exercise_with_sympy(ex)
        assert ok
        assert len(ex["buggy_rules"]) >= 2
        for rule in ex["buggy_rules"]:
            assert len(rule["socratic_hints"]) == 3
            assert rule["root_cause_node_id"] in graph_nodes
        assert ex["protege_challenge"]["classmate_claim_fr"]
        print(f"  [OK] {report}")

    # 5. Classe synthétique 80 élèves (zéro PII)
    students = synthetic_class["students"]
    assert len(students) == 80
    assert synthetic_class["metadata"]["is_synthetic"] is True
    forbidden_pii_keys = {"name", "first_name", "last_name", "nom", "prenom", "email", "phone", "telephone", "address", "adresse", "birth_date"}
    id_pattern = re.compile(r"^SYNTHETIC_STUDENT_(0[0-7][0-9]|080)$")
    seen_ids = set()
    for idx, st in enumerate(students, start=1):
        assert st["is_synthetic"] is True
        assert st["student_id"] == f"SYNTHETIC_STUDENT_{idx:03d}"
        assert id_pattern.match(st["student_id"])
        assert st["student_id"] not in seen_ids
        seen_ids.add(st["student_id"])
        assert forbidden_pii_keys.isdisjoint(set(st.keys())), f"Clé PII détectée dans {st['student_id']}"
        assert set(st["bkt_vectors"].keys()) == set(graph_nodes.keys())
        for vec in st["bkt_vectors"].values():
            assert vec["alpha"] > 0 and vec["beta"] > 0 and 0.0 <= vec["p_mastery"] <= 1.0
    print(
        f"\n[OK] Classe synthétique vérifiée : 80 élèves (SYNTHETIC_STUDENT_001..080), "
        f"zéro PII, urbain={synthetic_class['metadata']['zone_distribution']['urbain']}, "
        f"rural={synthetic_class['metadata']['zone_distribution']['rural']}, "
        f"risque_décrochage={synthetic_class['metadata']['dropout_risk_distribution']}"
    )
    print("\n=== TOUTES LES ASSERTIONS ONT RÉUSSI (100 %) ===")


def main() -> None:
    curriculum = {
        "metadata": {
            "project": "Sankofa Study — Édition 1ère D (Mathématiques Côte d'Ivoire)",
            "hackathon": "NAWEIL Hackathon (19 décembre 2026)",
            "source_officielle": OFFICIAL_SOURCE,
            "validation_status": "VALIDATED_BY_TEACHER",
            "math_verification_engine": f"SymPy {sp.__version__} + math.comb/perm + Fraction",
            "offline_ready": True,
        },
        "chapters": build_chapters(),
        "causal_graph": build_causal_graph(),
        "motion_capsules": build_motion_capsules(),
        "exercises": build_exercises(),
    }

    synthetic_class = build_synthetic_class_80(seed=42)
    validate_all(curriculum, synthetic_class)

    apc_path = OUTPUT_DIR / "apc_1d_maths.json"
    syn_path = OUTPUT_DIR / "synthetic_class_80.json"

    apc_path.write_text(json.dumps(curriculum, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    syn_path.write_text(json.dumps(synthetic_class, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(f"\nFichiers écrits :\n - {apc_path.name} ({apc_path.stat().st_size:,} octets)\n - {syn_path.name} ({syn_path.stat().st_size:,} octets)")


if __name__ == "__main__":
    main()

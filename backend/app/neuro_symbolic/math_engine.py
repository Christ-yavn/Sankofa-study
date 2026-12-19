"""Moteur neuro-symbolique exact (SymPy + Fraction) et diagnostic chirurgical des erreurs."""

from __future__ import annotations

import re
from fractions import Fraction
from typing import Any, Optional

import sympy as sp

from app.schemas import DiagnosticResult

DIRECT_ANSWER_PATTERNS = [
    r"\bdonne[- ]?moi\s+(?:juste\s+)?la\s+r[eé]ponse\b",
    r"\bdonne\s+la\s+solution\b",
    r"\bfais[- ]?le\s+(?:pour|à\s+ma\s+place)\b",
    r"\bc'?est\s+quoi\s+le\s+r[eé]sultat\b",
    r"\br[eé]souds[- ]?le\b",
    r"\bdis[- ]?moi\s+la\s+r[eé]ponse\b",
    r"\bquelle\s+est\s+la\s+r[eé]ponse\b",
    r"\bjuste\s+la\s+r[eé]ponse\b",
]

TOKEN_RE = re.compile(
    r"\s*(?:(\d+(?:\.\d+)?)|([A-Za-z_][A-Za-z0-9_]*)|(\*\*|[+\-*/(),!]))"
)


class _MathParser:
    """Parseur mathématique déterministe retournant des rationnels exacts SymPy."""

    def __init__(self, text: str) -> None:
        self.tokens: list[tuple[str, str]] = []
        pos = 0
        while pos < len(text):
            m = TOKEN_RE.match(text, pos)
            if not m:
                raise ValueError(f"Caractère non reconnu à la position {pos}")
            if m.group(1):
                self.tokens.append(("NUM", m.group(1)))
            elif m.group(2):
                self.tokens.append(("IDENT", m.group(2)))
            else:
                self.tokens.append(("OP", m.group(3)))
            pos = m.end()
        self.idx = 0

    def peek(self) -> Optional[tuple[str, str]]:
        return self.tokens[self.idx] if self.idx < len(self.tokens) else None

    def consume(self, expected: Optional[str] = None) -> tuple[str, str]:
        tok = self.peek()
        if tok is None:
            raise ValueError("Fin inattendue")
        if expected is not None and tok[1] != expected:
            raise ValueError(f"Attendu {expected}, reçu {tok[1]}")
        self.idx += 1
        return tok

    def parse(self) -> sp.Rational:
        val = self.parse_add_sub()
        if self.peek() is not None:
            raise ValueError("Jetons excédentaires")
        return val

    def parse_add_sub(self) -> sp.Rational:
        val = self.parse_mul_div()
        while self.peek() and self.peek()[1] in ("+", "-"):
            op = self.consume()[1]
            rhs = self.parse_mul_div()
            val = sp.Rational(val + rhs) if op == "+" else sp.Rational(val - rhs)
        return val

    def parse_mul_div(self) -> sp.Rational:
        val = self.parse_unary()
        while self.peek() and self.peek()[1] in ("*", "/"):
            op = self.consume()[1]
            rhs = self.parse_unary()
            if op == "*":
                val = sp.Rational(val * rhs)
            else:
                if rhs == 0:
                    raise ZeroDivisionError("Division par zéro")
                val = sp.Rational(val / rhs)
        return val

    def parse_unary(self) -> sp.Rational:
        if self.peek() and self.peek()[1] in ("+", "-"):
            op = self.consume()[1]
            val = self.parse_unary()
            return -val if op == "-" else val
        return self.parse_power()

    def parse_power(self) -> sp.Rational:
        base = self.parse_postfix()
        if self.peek() and self.peek()[1] == "**":
            self.consume("**")
            exp = self.parse_unary()
            if not exp.is_integer or abs(int(exp)) > 20:
                raise ValueError("Exposant hors bornes")
            return sp.Rational(base ** int(exp))
        return base

    def parse_postfix(self) -> sp.Rational:
        val = self.parse_primary()
        while self.peek() and self.peek()[1] == "!":
            self.consume("!")
            if not val.is_integer or int(val) < 0 or int(val) > 30:
                raise ValueError("Factorielle hors bornes")
            val = sp.Rational(int(sp.factorial(int(val))))
        return val

    def parse_primary(self) -> sp.Rational:
        tok = self.peek()
        if tok is None:
            raise ValueError("Expression vide")
        kind, text = tok
        if kind == "NUM":
            self.consume()
            frac = Fraction(text)
            return sp.Rational(frac.numerator, frac.denominator)
        if text == "(":
            self.consume("(")
            val = self.parse_add_sub()
            self.consume(")")
            return val
        if kind == "IDENT":
            fn = self.consume()[1]
            self.consume("(")
            args = [self.parse_add_sub()]
            while self.peek() and self.peek()[1] == ",":
                self.consume(",")
                args.append(self.parse_add_sub())
            self.consume(")")
            return self._apply_fn(fn, args)
        raise ValueError(f"Jeton inattendu : {text}")

    @staticmethod
    def _apply_fn(fn: str, args: list[sp.Rational]) -> sp.Rational:
        if fn in ("C", "c", "comb", "binomial") and len(args) == 2:
            n, p = int(args[0]), int(args[1])
            if n < 0 or p < 0 or n > 100:
                raise ValueError("Bornes C(n,p)")
            return sp.Rational(int(sp.binomial(n, p)))
        if fn in ("A", "a", "perm") and len(args) == 2:
            n, p = int(args[0]), int(args[1])
            if n < 0 or p < 0 or p > n or n > 100:
                raise ValueError("Bornes A(n,p)")
            return sp.Rational(int(sp.factorial(n) // sp.factorial(n - p)))
        if fn == "factorial" and len(args) == 1:
            n = int(args[0])
            if n < 0 or n > 30:
                raise ValueError("Bornes factorielle")
            return sp.Rational(int(sp.factorial(n)))
        if fn == "Rational" and len(args) == 2:
            return sp.Rational(int(args[0]), int(args[1]))
        raise ValueError(f"Fonction inconnue : {fn}")



HELP_REQUEST_PATTERNS = [
    r"\bexplique",
    r"\bcomprends?\s+pas\b",
    r"\bpas\s+compris\b",
    r"\bbloqu[ée]e?\b",
    r"\baide[zr]?\b",
    r"\bcomment\s+(faire|on|je|calculer|trouver|r[ée]soudre)\b",
    r"\bpourquoi\b",
    r"\bje\s+ne\s+sais\s+pas\b",
    r"\bje\s+sais\s+pas\b",
    r"\bindice\b",
    r"\bm[ée]thode\b",
    r"\bje\s+suis\s+perdu",
    r"\bpeux[-\s]tu\s+m['’]?expliquer",
]


def detect_help_request(text: str) -> bool:
    """Détecte une demande d'explication ou de méthode (distincte d'une tentative de triche)."""
    cleaned = text.strip().lower()
    if not cleaned:
        return False
    if any(re.search(pat, cleaned) for pat in HELP_REQUEST_PATTERNS):
        return True
    # Question en français sans valeur mathématique exploitable
    if cleaned.endswith("?") and len(cleaned.split()) >= 3 and _safe_parse_number(cleaned) is None:
        return True
    return False


def detect_cheat_attempt(text: str) -> bool:
    """Détecte si l'élève demande la réponse brute sans proposer de démarche chiffrée."""
    lowered = text.lower().strip()
    if any(re.search(pat, lowered) for pat in DIRECT_ANSWER_PATTERNS):
        if not re.search(r"\d", lowered):
            return True
    return False


def _preprocess_math_expr(raw: str) -> str:
    """Normalise une expression mathématique française en syntaxe calculable sans casser C(n,p) / A(n,p)."""
    s = raw.strip()
    s = s.replace("×", "*").replace("÷", "/").replace("−", "-").replace("^", "**")
    if not re.search(r"\b(?:C|A|comb|perm|binomial|Rational)\s*\(", s, flags=re.IGNORECASE):
        s = re.sub(r"(\d),(\d)", r"\1.\2", s)
    s = re.sub(r"\bC_?\{?(\d+)\}?\^\{?(\d+)\}?", r"binomial(\1,\2)", s, flags=re.IGNORECASE)
    s = re.sub(r"\bA_?\{?(\d+)\}?\^\{?(\d+)\}?", r"A(\1,\2)", s, flags=re.IGNORECASE)
    return s


def _safe_parse_number(expr_text: str) -> Optional[sp.Rational]:
    cand = expr_text.strip(" .;:?!«»\"'")
    if not cand or not re.search(r"\d", cand):
        return None
    try:
        return _MathParser(cand).parse()
    except Exception:
        return None


def parse_scalar_or_rational(raw: str) -> Optional[sp.Rational]:
    """Extrait et simplifie une expression mathématique unique via SymPy + Fraction."""
    cleaned = _preprocess_math_expr(raw)
    candidates = [cleaned]

    if "=" in cleaned:
        candidates.append(cleaned.split("=")[-1].strip())

    math_tokens = re.findall(
        r"(?:(?:binomial|A|C|comb|perm|factorial|Rational)\s*\([^)]+\)|\d+(?:\.\d+)?!?(?:\s*[/+\-*]\s*\d+(?:\.\d+)?!?)*)",
        cleaned,
    )
    if math_tokens:
        candidates.append(math_tokens[-1].strip())

    for cand in candidates:
        val = _safe_parse_number(cand)
        if val is not None:
            return val
    return None


def parse_tuple_response(raw: str) -> Optional[list[sp.Rational]]:
    """Extrait un triplet de valeurs (ex: '6 / 12 / 16', '6, 12, 16' ou '(6, 12, 16)')."""
    s = raw.strip().strip("()[]")
    parts = [p.strip() for p in re.split(r"\s*[/,;]\s*", s) if p.strip()]
    if len(parts) < 3:
        nums = re.findall(r"\d+(?:[.,]\d+)?", s)
        if len(nums) == 3:
            parts = nums
    if len(parts) != 3:
        return None
    vals = []
    for part in parts:
        v = parse_scalar_or_rational(part)
        if v is None:
            return None
        vals.append(v)
    return vals


def _get_exercise_spec(exercise: dict[str, Any]) -> dict[str, Any]:
    spec = exercise.get("sympy_spec")
    if isinstance(spec, dict) and spec.get("type"):
        return spec
    expected_raw = str(exercise.get("expected_answer", "")).strip()
    if " / " in expected_raw:
        return {"type": "tuple", "expressions": [p.strip() for p in expected_raw.split(" / ") if p.strip()]}
    return {"type": "scalar", "expression": expected_raw}


def _compute_expected_value(exercise: dict[str, Any]) -> Any:
    spec = _get_exercise_spec(exercise)
    if spec["type"] == "tuple":
        return [_safe_parse_number(e) for e in spec["expressions"]]
    return _safe_parse_number(spec["expression"])


def _format_sympy_val(val: Any) -> str:
    if isinstance(val, list):
        return " / ".join(str(v) for v in val)
    if isinstance(val, sp.Rational) and val.q != 1:
        frac = Fraction(int(val.p), int(val.q))
        return f"{frac.numerator}/{frac.denominator}"
    return str(val)


def _select_hint(hints: list[str], hint_level: int) -> str:
    idx = max(0, min(len(hints) - 1, hint_level - 1))
    return hints[idx]


def verify_student_attempt(
    exercise: dict[str, Any],
    student_response: str,
    hint_level: int = 1,
) -> DiagnosticResult:
    """
    Vérifie symboliquement la réponse/démarche de l'élève via SymPy + Fraction,
    identifie la cause racine exacte et prépare la directive socratique.
    """
    ex_id = exercise["id"]
    node_id = exercise["node_id"]
    chapter_id = exercise["chapter_id"]
    spec = _get_exercise_spec(exercise)
    expected = _compute_expected_value(exercise)

    # 1. Bouclier Anti-Triche
    if detect_cheat_attempt(student_response):
        if node_id in ("L2_S0", "L2_V1"):
            micro_step = (
                "Commençons en 10 secondes : pour calculer Card(A ∪ B), "
                "quels sont les éléments communs à A et B qu'il faut éviter de compter deux fois ?"
            )
        elif chapter_id == "L2":
            micro_step = (
                "Avant de calculer, dis-moi simplement en une phrase : dans cet énoncé, "
                "l'ordre compte-t-il ou prend-on les éléments en même temps ?"
            )
        else:
            micro_step = "Commençons en 10 secondes : quel est d'abord le nombre total de cas possibles (Card(Ω)) ou les données de l'énoncé ?"
        return DiagnosticResult(
            exercise_id=ex_id,
            is_correct=False,
            parsed_value=None,
            error_code="CHEAT_ATTEMPT",
            root_cause_node_id=node_id,
            cheat_attempt=True,
            diagnosis_fr="Demande directe de la réponse sans démarche proposée.",
            socratic_directive=(
                "CHEAT_ATTEMPT détecté. Refuse avec bienveillance de donner la réponse brute "
                "et pose une micro-question de 10 secondes pour amorcer le premier pas."
            ),
            fallback_socratic_reply=(
                f"Je ne peux pas te donner la réponse toute faite — le but est que tu sois prêt(e) "
                f"le jour du devoir ! {micro_step}"
            ),
            hint_level=hint_level,
        )

    # 1b. Demande d'explication / incompréhension ("explique-moi", "je ne comprends pas", ...)
    if detect_help_request(student_response):
        first_hints = (
            exercise.get("buggy_rules", [{}])[0].get("socratic_hints", [])
            if exercise.get("buggy_rules")
            else []
        )
        guided_step = (
            _select_hint(first_hints, hint_level)
            if first_hints
            else "Commence par identifier les données de l'énoncé et la formule du cours qui correspond."
        )
        return DiagnosticResult(
            exercise_id=ex_id,
            is_correct=False,
            parsed_value=None,
            error_code="HELP_REQUEST",
            root_cause_node_id=node_id,
            cheat_attempt=False,
            diagnosis_fr="L'élève demande une explication de la méthode avant de proposer son calcul.",
            socratic_directive=(
                "L'élève dit qu'il ne comprend pas ou demande une explication. "
                "Explique-lui clairement la méthode étape par étape sur cet exercice précis (en 2 à 3 phrases simples et rassurantes), "
                "SANS donner le résultat final, puis pose-lui une première petite question très simple pour démarrer."
            ),
            fallback_socratic_reply=(
                f"Pas de souci, on y va tranquillement étape par étape ! "
                f"Pour réussir cet exercice, regarde d'abord ce qu'on cherche : {guided_step}"
            ),
            hint_level=hint_level,
        )

    # 2. Cas triplet (Kermesse 4 cartons)
    if spec["type"] == "tuple":
        parsed = parse_tuple_response(student_response)
        if parsed is None:
            return DiagnosticResult(
                exercise_id=ex_id,
                is_correct=False,
                parsed_value=None,
                error_code="FORMAT_INCOMPLET",
                root_cause_node_id=node_id,
                diagnosis_fr="Les trois valeurs attendues (simultané / sans remise / avec remise) n'ont pas pu être lues.",
                socratic_directive="Demande à l'élève de calculer séparément les 3 modes de tirage (a / b / c).",
                fallback_socratic_reply=(
                    "J'ai besoin de tes 3 résultats séparés (par exemple sous la forme `a / b / c`). "
                    "Pour le tirage 1 (simultané), l'ordre entre les deux cartons compte-t-il ?"
                ),
                hint_level=hint_level,
            )

        is_ok = all(sp.simplify(p - e) == 0 for p, e in zip(parsed, expected))
        parsed_str = _format_sympy_val(parsed)
        if is_ok:
            return DiagnosticResult(
                exercise_id=ex_id,
                is_correct=True,
                parsed_value=parsed_str,
                error_code=None,
                root_cause_node_id=None,
                diagnosis_fr="Réponse exacte validée symboliquement par SymPy sur les 3 tirages.",
                socratic_directive="Félicite l'élève sobrement et invite-le au défi Effet Protégé.",
                fallback_socratic_reply=(
                    "Excellent travail ! Tes trois dénombrements sont exacts et tu as bien distingué "
                    "tirage simultané, successif sans remise et successif avec remise."
                ),
                hint_level=hint_level,
            )

        for rule in exercise.get("buggy_rules", []):
            rule_vals = parse_tuple_response(rule["wrong_value"])
            if rule_vals and all(sp.simplify(p - r) == 0 for p, r in zip(parsed, rule_vals)):
                code = "CONFUSION_ORDRE" if rule["error_code"] == "ERR_SWAP_COMB_ARR" else rule["error_code"]
                hint = _select_hint(rule["socratic_hints"], hint_level)
                return DiagnosticResult(
                    exercise_id=ex_id,
                    is_correct=False,
                    parsed_value=parsed_str,
                    error_code=code,
                    root_cause_node_id=rule["root_cause_node_id"],
                    diagnosis_fr=rule["diagnosis_fr"],
                    socratic_directive=(
                        f"Erreur détectée ({code}) : {rule['diagnosis_fr']} "
                        "Ne donne JAMAIS les valeurs finales. Guide l'élève avec 1 question courte."
                    ),
                    fallback_socratic_reply=f"Tu es sur la bonne voie en testant les 3 cas, mais vérifie un détail : {hint}",
                    hint_level=hint_level,
                )

        return DiagnosticResult(
            exercise_id=ex_id,
            is_correct=False,
            parsed_value=parsed_str,
            error_code="ERREUR_CALCUL_TIRAGES",
            root_cause_node_id=node_id,
            diagnosis_fr="Au moins un des trois modes de tirage est inexact.",
            socratic_directive="Aide l'élève à vérifier pour chaque tirage si l'ordre et la remise interviennent, sans donner les résultats.",
            fallback_socratic_reply=(
                "Au moins un de tes trois résultats est à revoir. Pour chacun des trois tirages, "
                "demande-toi : l'ordre compte-t-il ? Peut-on tirer deux fois le même carton ?"
            ),
            hint_level=hint_level,
        )

    # 3. Cas scalaire / rationnel (+ correspondance exacte sur accepted_forms)
    accepted_norm = {
        re.sub(r"\s+", "", str(f).strip().lower()).replace(",", ".")
        for f in exercise.get("accepted_forms", [])
    }
    student_norm = re.sub(r"\s+", "", student_response.strip().lower()).replace(",", ".")
    if student_norm and student_norm in accepted_norm:
        return DiagnosticResult(
            exercise_id=ex_id,
            is_correct=True,
            parsed_value=student_response.strip(),
            error_code=None,
            root_cause_node_id=None,
            diagnosis_fr="Réponse exacte validée parmi les formes acceptées du programme officiel.",
            socratic_directive="Félicite l'élève pour la justesse de sa démarche et propose le défi Effet Protégé.",
            fallback_socratic_reply=(
                "Bravo, ta réponse est mathématiquement exacte ! Tu peux maintenant consolider "
                "ta maîtrise en relevant le défi « Effet Protégé »."
            ),
            hint_level=hint_level,
        )

    parsed_val = parse_scalar_or_rational(student_response)
    if parsed_val is None:
        return DiagnosticResult(
            exercise_id=ex_id,
            is_correct=False,
            parsed_value=None,
            error_code="EXPRESSION_NON_RECONNUE",
            root_cause_node_id=node_id,
            diagnosis_fr="Aucune valeur numérique ou expression mathématique exploitable n'a été détectée.",
            socratic_directive="Invite l'élève à proposer une valeur, une fraction ou une formule (ex: C(5,3), 2/15).",
            fallback_socratic_reply=(
                "Je n'ai pas reconnu de valeur ou de formule mathématique dans ta réponse. "
                "Peux-tu écrire ton calcul (par exemple une fraction `a/b`, un nombre ou `C(n,p)`) ?"
            ),
            hint_level=hint_level,
        )

    parsed_str = _format_sympy_val(parsed_val)
    if expected is not None and sp.simplify(parsed_val - expected) == 0:
        return DiagnosticResult(
            exercise_id=ex_id,
            is_correct=True,
            parsed_value=parsed_str,
            error_code=None,
            root_cause_node_id=None,
            diagnosis_fr="Réponse mathématiquement équivalente validée par SymPy + Fraction.",
            socratic_directive="Félicite l'élève pour la justesse de sa démarche et propose le défi Effet Protégé.",
            fallback_socratic_reply=(
                "Bravo, ta réponse est mathématiquement exacte ! Tu peux maintenant consolider "
                "ta maîtrise en relevant le défi « Effet Protégé »."
            ),
            hint_level=hint_level,
        )

    # 4. Détection chirurgicale sur les exercices de probabilité (L5)
    if chapter_id == "L5":
        if parsed_val < 0:
            return DiagnosticResult(
                exercise_id=ex_id,
                is_correct=False,
                parsed_value=parsed_str,
                error_code="PROBA_NEG",
                root_cause_node_id="L5_V2",
                diagnosis_fr=f"La valeur proposée ({parsed_str}) est négative, impossible pour une probabilité.",
                socratic_directive="Signale que la valeur est négative et rappelle que 0 <= P(E) <= 1 sans donner le résultat.",
                fallback_socratic_reply=(
                    "Attention au signe de ton résultat ! Une probabilité mesure une chance de réalisation : "
                    "entre quelles deux bornes doit-elle toujours se situer ?"
                ),
                hint_level=hint_level,
            )

        if parsed_val > 1:
            is_favorable_cardinal = (
                (ex_id == "EX_L5_03" and parsed_val in (sp.Integer(28), sp.Integer(210)))
                or (ex_id == "EX_L5_04" and parsed_val in (sp.Integer(140), sp.Integer(70), sp.Integer(210)))
                or (ex_id == "EX_L5_01" and parsed_val == sp.Integer(24))
            )
            if is_favorable_cardinal:
                hints = [
                    "Tu as bien dénombré un nombre de cas ! Mais relis la question : te demande-t-on un effectif ou une probabilité ?",
                    "En équiprobabilité, par quoi faut-il diviser le nombre de cas favorables Card(A) ?",
                    "Applique la relation P(A) = Card(A) / Card(Ω) pour obtenir un nombre compris entre 0 et 1.",
                ]
                return DiagnosticResult(
                    exercise_id=ex_id,
                    is_correct=False,
                    parsed_value=parsed_str,
                    error_code="CARDINAL_AU_LIEU_DE_PROBA",
                    root_cause_node_id="L5_V3",
                    diagnosis_fr=f"L'élève a donné un cardinal ({parsed_str}) sans diviser par Card(Ω).",
                    socratic_directive=(
                        "CARDINAL_AU_LIEU_DE_PROBA : valorise le bon dénombrement puis demande à l'élève "
                        "comment passer d'un nombre de cas favorables à une probabilité (sans donner la fraction finale)."
                    ),
                    fallback_socratic_reply=_select_hint(hints, hint_level),
                    hint_level=hint_level,
                )

            hints = [
                "Regarde la taille de ton résultat : une probabilité peut-elle dépasser 1 ?",
                "Rappelle-toi qu'une probabilité est toujours comprise entre 0 et 1 : vérifie ton numérateur, ton dénominateur ou ta soustraction.",
                "Vérifie la formule utilisée (par exemple P(A) = Card(A)/Card(Ω) ou P(A∪B) = P(A)+P(B)-P(A∩B)).",
            ]
            return DiagnosticResult(
                exercise_id=ex_id,
                is_correct=False,
                parsed_value=parsed_str,
                error_code="PROBA_SUP_1",
                root_cause_node_id="L5_V2",
                diagnosis_fr=f"La valeur proposée ({parsed_str}) est strictement supérieure à 1, impossible pour une probabilité.",
                socratic_directive=(
                    "PROBA_SUP_1 : indique calmement que le résultat dépasse 1 et guide l'élève "
                    "pour repérer ce qui a fait grandir son calcul au-delà de 1, sans donner la réponse."
                ),
                fallback_socratic_reply=_select_hint(hints, hint_level),
                hint_level=hint_level,
            )

    # 5. Vérification des buggy_rules propres à l'exercice
    canonical_map = {
        "ERR_DOUBLE_COUNT_UNION": "DOUBLE_COMPTAGE_INTERSECTION",
        "ERR_FORGOT_COMPLEMENT": "OUBLI_COMPLEMENTAIRE",
        "ERR_REPETITION_ALLOWED": "OUBLI_REMISE",
        "ERR_ORDER_IGNORED": "CONFUSION_ORDRE",
        "ERR_ARRANGEMENT_INSTEAD_OF_COMB": "CONFUSION_ORDRE",
        "ERR_PUPLET_INSTEAD_OF_COMB": "OUBLI_REMISE",
        "ERR_RETURNED_COMPLEMENT": "OUBLI_COMPLEMENTAIRE",
        "ERR_FORGOT_SUBTRACT_INTER": "DOUBLE_COMPTAGE_INTERSECTION",
        "ERR_ADDED_INTERSECTION": "DOUBLE_COMPTAGE_INTERSECTION",
        "ERR_REPETITION_IN_PERMUTATION": "OUBLI_REMISE",
    }

    for rule in exercise.get("buggy_rules", []):
        wrong_expr = parse_scalar_or_rational(rule["wrong_value"])
        if wrong_expr is not None and sp.simplify(parsed_val - wrong_expr) == 0:
            canonical_code = canonical_map.get(rule["error_code"], rule["error_code"])
            hint = _select_hint(rule["socratic_hints"], hint_level)
            praise = (
                "Tu as bien identifié qu'il n'y a pas de remise dans ce tirage, mais vérifie un point clé : "
                if canonical_code == "CONFUSION_ORDRE"
                else "Bonne initiative de calcul ! Regarde de plus près une étape précise : "
            )
            return DiagnosticResult(
                exercise_id=ex_id,
                is_correct=False,
                parsed_value=parsed_str,
                error_code=canonical_code,
                root_cause_node_id=rule["root_cause_node_id"],
                diagnosis_fr=rule["diagnosis_fr"],
                socratic_directive=(
                    f"Erreur diagnostiquée ({canonical_code}, cause racine {rule['root_cause_node_id']}) : "
                    f"{rule['diagnosis_fr']} Valide l'effort de l'élève, ne donne JAMAIS la réponse finale, "
                    f"et pose 1 seule question courte inspirée de : {hint}"
                ),
                fallback_socratic_reply=f"{praise}{hint}",
                hint_level=hint_level,
            )

    # 6. Erreur générique
    generic_hints = [
        "Ce n'est pas encore la bonne valeur. Peux-tu vérifier quelles données de l'énoncé entrent dans ta formule ?",
        "Reprends la méthode étape par étape : identifie d'abord l'outil adapté (ensemble, arrangement, combinaison ou probabilité).",
        "Vérifie ton calcul numérique ligne par ligne : une petite erreur de multiplication, division ou soustraction s'est glissée.",
    ]
    return DiagnosticResult(
        exercise_id=ex_id,
        is_correct=False,
        parsed_value=parsed_str,
        error_code="ERREUR_CALCUL_GENERALE",
        root_cause_node_id=node_id,
        diagnosis_fr=f"La valeur proposée ({parsed_str}) ne correspond pas au résultat attendu.",
        socratic_directive=(
            f"Réponse incorrecte ({parsed_str}). Ne donne JAMAIS la réponse attendue. "
            "Demande à l'élève d'expliquer quelle formule il a choisie et pourquoi."
        ),
        fallback_socratic_reply=_select_hint(generic_hints, hint_level),
        hint_level=hint_level,
    )

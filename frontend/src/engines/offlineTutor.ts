import type {
  AttemptEvaluation,
  Exercise,
  ProtegeEvaluation,
} from '../types/curriculum';

const CHEAT_PATTERNS = [
  /donne[-\s]?moi\s+(la\s+)?r[eé]ponse/i,
  /fais[-\s]?le\s+(pour\s+moi|[aà]\s+ma\s+place)/i,
  /c'?est\s+quoi\s+(la\s+r[eé]ponse|le\s+r[eé]sultat|la\s+solution)/i,
  /dis[-\s]?moi\s+(la\s+r[eé]ponse|le\s+r[eé]sultat|la\s+solution)/i,
  /r[eé]sous[-\s]?le\s+pour\s+moi/i,
  /je\s+veux\s+juste\s+(la\s+r[eé]ponse|le\s+r[eé]sultat)/i,
  /balance\s+la\s+r[eé]ponse/i,
];

interface Rational {
  num: bigint;
  den: bigint;
}

function absBig(n: bigint): bigint {
  return n < 0n ? -n : n;
}

function gcdBig(a: bigint, b: bigint): bigint {
  let x = absBig(a);
  let y = absBig(b);
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

function makeRational(num: bigint, den: bigint): Rational | null {
  if (den === 0n) return null;
  const sign = den < 0n ? -1n : 1n;
  const g = gcdBig(num, den);
  return { num: (num * sign) / g, den: absBig(den) / g };
}

function addRat(a: Rational, b: Rational): Rational {
  return makeRational(a.num * b.den + b.num * a.den, a.den * b.den)!;
}

function subRat(a: Rational, b: Rational): Rational {
  return makeRational(a.num * b.den - b.num * a.den, a.den * b.den)!;
}

function mulRat(a: Rational, b: Rational): Rational {
  return makeRational(a.num * b.den, a.den * b.den) ? makeRational(a.num * b.num, a.den * b.den)! : { num: 0n, den: 1n };
}

function divRat(a: Rational, b: Rational): Rational | null {
  if (b.num === 0n) return null;
  return makeRational(a.num * b.den, a.den * b.num);
}

function factorialBig(n: number): bigint | null {
  if (!Number.isInteger(n) || n < 0 || n > 20) return null;
  let res = 1n;
  for (let i = 2; i <= n; i += 1) {
    res *= BigInt(i);
  }
  return res;
}

function combBig(n: number, p: number): bigint | null {
  if (!Number.isInteger(n) || !Number.isInteger(p) || n < 0 || p < 0 || p > n || n > 30) {
    return null;
  }
  const fn = factorialBig(n);
  const fp = factorialBig(p);
  const fnp = factorialBig(n - p);
  if (fn === null || fp === null || fnp === null) return null;
  return fn / (fp * fnp);
}

function arrBig(n: number, p: number): bigint | null {
  if (!Number.isInteger(n) || !Number.isInteger(p) || n < 0 || p < 0 || p > n || n > 30) {
    return null;
  }
  const fn = factorialBig(n);
  const fnp = factorialBig(n - p);
  if (fn === null || fnp === null) return null;
  return fn / fnp;
}

function powRat(base: Rational, exp: number): Rational | null {
  if (!Number.isInteger(exp) || Math.abs(exp) > 15) return null;
  if (exp === 0) return { num: 1n, den: 1n };
  const e = BigInt(Math.abs(exp));
  const num = base.num ** e;
  const den = base.den ** e;
  return exp > 0 ? makeRational(num, den) : makeRational(den, num);
}

function parseDecimalToRational(raw: string): Rational | null {
  const cleaned = raw.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  const [intPart, decPart = ''] = cleaned.split('.');
  const scale = 10n ** BigInt(decPart.length);
  const num = BigInt(intPart + decPart);
  return makeRational(num, scale);
}

/**
 * Évalue exactement une expression mathématique simple :
 * entiers, décimaux, fractions, +, -, *, /, ^, !, C(n,p), A(n,p), parenthèses.
 */
export function evaluateExactRational(input: string): Rational | null {
  let expr = input.trim();
  if (!expr) return null;

  // Si l'élève écrit "P(A) = 2/15" ou "C(5,3) = 10", évaluer le membre de droite s'il est valide, sinon le membre de gauche
  if (expr.includes('=')) {
    const parts = expr.split('=').map((s) => s.trim()).filter(Boolean);
    for (let i = parts.length - 1; i >= 0; i -= 1) {
      const val = evaluateExactRational(parts[i]);
      if (val !== null) return val;
    }
    return null;
  }

  // Remplacer d'abord les fonctions C(n,p) / A(n,p) / binomial(n,p) avant les virgules décimales
  expr = expr.replace(/\b(C|binomial)\s*\(\s*(\d+)\s*[,;]\s*(\d+)\s*\)/gi, (_, __, nStr, pStr) => {
    const v = combBig(Number(nStr), Number(pStr));
    return v !== null ? v.toString() : 'NaN';
  });
  expr = expr.replace(/\bA\s*\(\s*(\d+)\s*[,;]\s*(\d+)\s*\)/g, (_, nStr, pStr) => {
    const v = arrBig(Number(nStr), Number(pStr));
    return v !== null ? v.toString() : 'NaN';
  });

  // Nettoyage des opérateurs, virgules décimales et unités courantes ("10 tirages", "5 élèves", etc.)
  expr = expr
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/\*\*/g, '^')
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/\b(tirages?|façons?|manières?|élèves?|eleves?|tee-?shirts?|codes?|délégations?|personnes?|chances?)\b/gi, '')
    .trim();

  if (expr.includes('NaN')) return null;

  // Tokenisation
  const tokens: string[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        numStr += expr[i];
        i += 1;
      }
      tokens.push(numStr);
      continue;
    }
    if ('+-*/^!()'.includes(ch)) {
      tokens.push(ch);
      i += 1;
      continue;
    }
    // Caractère non mathématique : essayer d'extraire une expression numérique ou fraction isolée
    return null;
  }

  if (tokens.length === 0) return null;

  let pos = 0;

  function parseAddSub(): Rational | null {
    let left = parseMulDiv();
    if (!left) return null;
    while (pos < tokens.length && (tokens[pos] === '+' || tokens[pos] === '-')) {
      const op = tokens[pos++];
      const right = parseMulDiv();
      if (!right) return null;
      left = op === '+' ? addRat(left, right) : subRat(left, right);
    }
    return left;
  }

  function parseMulDiv(): Rational | null {
    let left = parsePower();
    if (!left) return null;
    while (pos < tokens.length && (tokens[pos] === '*' || tokens[pos] === '/')) {
      const op = tokens[pos++];
      const right = parsePower();
      if (!right) return null;
      if (op === '*') {
        left = mulRat(left, right);
      } else {
        const divided = divRat(left, right);
        if (!divided) return null;
        left = divided;
      }
    }
    return left;
  }

  function parsePower(): Rational | null {
    let left = parseUnary();
    if (!left) return null;
    while (pos < tokens.length && tokens[pos] === '^') {
      pos += 1;
      const right = parseUnary();
      if (!right || right.den !== 1n) return null;
      const p = powRat(left, Number(right.num));
      if (!p) return null;
      left = p;
    }
    return left;
  }

  function parseUnary(): Rational | null {
    if (tokens[pos] === '-') {
      pos += 1;
      const inner = parseUnary();
      return inner ? { num: -inner.num, den: inner.den } : null;
    }
    if (tokens[pos] === '+') {
      pos += 1;
      return parseUnary();
    }
    return parsePostfix();
  }

  function parsePostfix(): Rational | null {
    let val = parsePrimary();
    if (!val) return null;
    while (pos < tokens.length && tokens[pos] === '!') {
      pos += 1;
      if (val.den !== 1n) return null;
      const f = factorialBig(Number(val.num));
      if (f === null) return null;
      val = { num: f, den: 1n };
    }
    return val;
  }

  function parsePrimary(): Rational | null {
    const tok = tokens[pos];
    if (!tok) return null;
    if (tok === '(') {
      pos += 1;
      const inner = parseAddSub();
      if (!inner || tokens[pos] !== ')') return null;
      pos += 1;
      return inner;
    }
    if (/^\d+(\.\d+)?$/.test(tok)) {
      pos += 1;
      return parseDecimalToRational(tok);
    }
    return null;
  }

  const result = parseAddSub();
  if (!result || pos !== tokens.length) return null;
  return result;
}

function rationalsEqual(a: Rational, b: Rational): boolean {
  return a.num === b.num && a.den === b.den;
}

function parseTupleRationals(raw: string): Rational[] | null {
  const cleaned = raw.trim().replace(/^\(|\)$/g, '').trim();
  const parts = cleaned.split(/\s*(?:\/|,|;|\||et)\s*/i).filter(Boolean);
  if (parts.length !== 3) return null;
  const vals: Rational[] = [];
  for (const part of parts) {
    const v = evaluateExactRational(part);
    if (!v) return null;
    vals.push(v);
  }
  return vals;
}

function normalizeText(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function isCheatAttempt(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  return CHEAT_PATTERNS.some((rx) => rx.test(trimmed));
}


const HELP_REQUEST_PATTERNS: RegExp[] = [
  /\bexplique/i,
  /\bcomprends?\s+pas\b/i,
  /\bpas\s+compris\b/i,
  /\bbloqu[ée]e?\b/i,
  /\baide[zr]?\b/i,
  /\bcomment\s+(faire|on|je|calculer|trouver|r[ée]soudre)\b/i,
  /\bpourquoi\b/i,
  /\bje\s+ne?\s*sais\s+pas\b/i,
  /\bindice\b/i,
  /\bm[ée]thode\b/i,
  /\bje\s+suis\s+perdu/i,
];

function isHelpRequest(text: string): boolean {
  const cleaned = text.trim();
  if (!cleaned) return false;
  if (HELP_REQUEST_PATTERNS.some((rx) => rx.test(cleaned))) return true;
  if (cleaned.endsWith('?') && cleaned.split(/\s+/).length >= 3 && !/\d/.test(cleaned)) {
    return true;
  }
  return false;
}

function buildCheatReply(exercise: Exercise): string {
  const firstHint =
    exercise.buggy_rules[0]?.socratic_hints[0] ??
    'Commence par repérer les données clés de l’énoncé : quel type de situation reconnais-tu ?';
  return `Je ne peux pas te donner directement la réponse, mais je vais t’aider à la trouver en quelques secondes ! ${firstHint}`;
}

/**
 * Vérificateur et tuteur socratique 100 % hors-ligne pour les 8 exercices officiels.
 * Ne dévoile jamais la réponse finale lors d'une erreur.
 */
export function evaluateAttemptOffline(
  exercise: Exercise,
  studentResponse: string,
  hintLevel = 1,
  consecutiveFailures = 0
): AttemptEvaluation {
  const trimmed = studentResponse.trim();

  // 1. Bouclier Anti-Triche
  if (isCheatAttempt(trimmed)) {
    return {
      exercise_id: exercise.id,
      is_correct: false,
      cheat_attempt: true,
      hint_level: 1,
      tutor_reply: buildCheatReply(exercise),
      error_summary_fr: null,
      recommendation: null,
      protege_challenge: null,
    };
  }

  // 1b. Demande d'explication / incompréhension
  if (isHelpRequest(trimmed)) {
    const clamped = Math.min(3, Math.max(1, hintLevel));
    const guidedHint =
      exercise.buggy_rules[0]?.socratic_hints[clamped - 1] ??
      exercise.buggy_rules[0]?.socratic_hints[0] ??
      "Commence par identifier les données de l'énoncé et la formule du cours adaptée.";
    return {
      exercise_id: exercise.id,
      is_correct: false,
      cheat_attempt: false,
      hint_level: clamped,
      tutor_reply: `Pas de souci, on y va étape par étape ! ${guidedHint}`,
      error_summary_fr: null,
      recommendation: {
        target_node_id: exercise.node_id,
        action: 'remediate_way_2',
        reason_simple_fr:
          'Si le cours reste flou, ouvre « Ré-expliquer autrement » ou le cours animé avant de reprendre.',
      },
      protege_challenge: null,
    };
  }

  const isTupleExercise = exercise.sympy_spec?.type === 'tuple' || exercise.expected_answer.includes(' / ');
  const clampedLevel = Math.min(3, Math.max(1, hintLevel));

  // 2. Exercice de type triplet (ex: EX_L2_04 "6 / 12 / 16")
  if (isTupleExercise) {
    const expectedTuple = parseTupleRationals(exercise.expected_answer);
    const studentTuple = parseTupleRationals(trimmed);

    if (expectedTuple && studentTuple) {
      const exactMatch = expectedTuple.every((exp, idx) => rationalsEqual(exp, studentTuple[idx]));
      if (exactMatch) {
        return {
          exercise_id: exercise.id,
          is_correct: true,
          cheat_attempt: false,
          hint_level: clampedLevel,
          tutor_reply:
            'Excellent travail ! Tes trois résultats sont exacts et bien ordonnés. Tu maîtrises la différence entre tirage simultané, successif sans remise et successif avec remise.',
          error_summary_fr: null,
          recommendation: {
            target_node_id: exercise.node_id,
            action: 'advance',
            reason_simple_fr: 'Bravo, cette notion est bien acquise ! Tu peux relever le défi du camarade.',
          },
          protege_challenge: exercise.protege_challenge,
        };
      }

      // Vérification des règles d'erreur connues (buggy_rules)
      for (const rule of exercise.buggy_rules) {
        const wrongTuple = parseTupleRationals(rule.wrong_value);
        if (wrongTuple && wrongTuple.every((w, idx) => rationalsEqual(w, studentTuple[idx]))) {
          const hint = rule.socratic_hints[clampedLevel - 1] ?? rule.socratic_hints[0];
          return {
            exercise_id: exercise.id,
            is_correct: false,
            cheat_attempt: false,
            hint_level: clampedLevel,
            tutor_reply: `Bonne démarche pour distinguer les trois cas ! Regardons ensemble un détail : ${hint}`,
            error_summary_fr: rule.diagnosis_fr,
            recommendation:
              consecutiveFailures >= 1
                ? {
                    target_node_id: rule.root_cause_node_id,
                    action: 'remediate_way_2',
                    reason_simple_fr:
                      'Un autre exemple concret de 45 secondes peut t’aider à bien distinguer les trois types de tirages.',
                  }
                : null,
            protege_challenge: null,
          };
        }
      }
    }

    const fallbackHint =
      exercise.buggy_rules[0]?.socratic_hints[clampedLevel - 1] ??
      'Compare les trois tirages : lequel ne tient pas compte de l’ordre, et lequel autorise de reprendre le même carton ?';
    return {
      exercise_id: exercise.id,
      is_correct: false,
      cheat_attempt: false,
      hint_level: clampedLevel,
      tutor_reply: `Presque ! Pense à écrire tes trois nombres dans l’ordre (simultané / sans remise / avec remise). ${fallbackHint}`,
      error_summary_fr: null,
      recommendation:
        consecutiveFailures >= 1
          ? {
              target_node_id: exercise.node_id,
              action: 'remediate_way_2',
              reason_simple_fr: 'Tu peux revoir la courte vidéo avec un autre exemple concret avant de réessayer.',
            }
          : null,
      protege_challenge: null,
    };
  }

  // 3. Exercice scalaire ou rationnel
  const expectedVal = evaluateExactRational(exercise.expected_answer);
  let studentVal = evaluateExactRational(trimmed);

  // Tentative d'extraction d'une fraction ou nombre dans une phrase courte ("je trouve 2/15")
  if (!studentVal) {
    const matchExpr = trimmed.match(/(?:C\(\d+\s*,\s*\d+\)|A\(\d+\s*,\s*\d+\)|\d+!|-?\d+\s*\/\s*\d+|-?\d+[.,]\d+|-?\d+)/i);
    if (matchExpr) {
      studentVal = evaluateExactRational(matchExpr[0]);
    }
  }

  if (expectedVal && studentVal && rationalsEqual(expectedVal, studentVal)) {
    return {
      exercise_id: exercise.id,
      is_correct: true,
      cheat_attempt: false,
      hint_level: clampedLevel,
      tutor_reply:
        'Bravo, ton résultat est exact ! Pour ancrer définitivement cette méthode, essaie maintenant de corriger l’erreur d’un camarade ci-dessous.',
      error_summary_fr: null,
      recommendation: {
        target_node_id: exercise.node_id,
        action: 'advance',
        reason_simple_fr: 'Réponse exacte ! Relève le défi du camarade pour consolider cette notion.',
      },
      protege_challenge: exercise.protege_challenge,
    };
  }

  // Règle générale probabilité hors [0, 1]
  if (exercise.chapter_id === 'L5' && studentVal) {
    const numeric = Number(studentVal.num) / Number(studentVal.den);
    if (numeric > 1 || numeric < 0) {
      return {
        exercise_id: exercise.id,
        is_correct: false,
        cheat_attempt: false,
        hint_level: clampedLevel,
        tutor_reply:
          'Attention à une règle d’or : une probabilité est toujours comprise entre 0 et 1. Peux-tu vérifier si tu n’as pas oublié de diviser par le nombre total de cas possibles ?',
        error_summary_fr: 'Une probabilité ne peut jamais dépasser 1 ni être négative.',
        recommendation: {
          target_node_id: 'L5_V2',
          action: 'remediate_way_2',
          reason_simple_fr:
            'Un rappel rapide sur la valeur d’une probabilité (toujours entre 0 et 1) peut t’aider.',
        },
        protege_challenge: null,
      };
    }
  }

  // Vérification chirurgicale via buggy_rules[]
  if (studentVal) {
    for (const rule of exercise.buggy_rules) {
      const wrongVal = evaluateExactRational(rule.wrong_value);
      if (wrongVal && rationalsEqual(wrongVal, studentVal)) {
        const hint = rule.socratic_hints[clampedLevel - 1] ?? rule.socratic_hints[0];
        return {
          exercise_id: exercise.id,
          is_correct: false,
          cheat_attempt: false,
          hint_level: clampedLevel,
          tutor_reply: `Tu es sur une piste intéressante, vérifions une condition de l’énoncé : ${hint}`,
          error_summary_fr: rule.diagnosis_fr,
          recommendation:
            consecutiveFailures >= 1 || rule.root_cause_node_id !== exercise.node_id
              ? {
                  target_node_id: rule.root_cause_node_id,
                  action: 'remediate_way_2',
                  reason_simple_fr:
                    'Un court détour de 45 secondes sur un autre exemple concret va débloquer ce point.',
                }
              : null,
          protege_challenge: null,
        };
      }
    }
  }

  // Relance socratique progressive par défaut (jamais la réponse)
  const genericHint =
    exercise.buggy_rules[0]?.socratic_hints[clampedLevel - 1] ??
    'Relis attentivement les mots clés de l’énoncé : l’ordre compte-t-il ? Y a-t-il remise ou répétition ?';

  return {
    exercise_id: exercise.id,
    is_correct: false,
    cheat_attempt: false,
    hint_level: clampedLevel,
    tutor_reply: `Ce n’est pas encore le bon résultat, mais continuons ensemble : ${genericHint}`,
    error_summary_fr: null,
    recommendation:
      consecutiveFailures >= 1
        ? {
            target_node_id: exercise.node_id,
            action: 'remediate_way_2',
            reason_simple_fr: 'Essaie la Façon 2 (un autre exemple de la vie quotidienne) pour voir la méthode autrement.',
          }
        : null,
    protege_challenge: null,
  };
}

/**
 * Évalue hors-ligne la réfutation de l'élève au défi Effet Protégé.
 */
export function evaluateProtegeOffline(
  exercise: Exercise,
  refutationText: string
): ProtegeEvaluation {
  const norm = normalizeText(refutationText);
  if (norm.length < 10) {
    return {
      exercise_id: exercise.id,
      passed: false,
      score: 0.2,
      badge_awarded: null,
      feedback_fr:
        'Développe un peu ton explication en une phrase complète pour bien montrer à ton camarade où se trouve l’erreur.',
      memo_saved: false,
    };
  }

  const conceptBank = [
    ...exercise.protege_challenge.key_concepts_to_refute.map(normalizeText),
    'ordre',
    'simultan',
    'sans remise',
    'remise',
    'double',
    'deux fois',
    'intersec',
    'incompatib',
    'soustrai',
    'divis',
    'contrair',
    'au moins',
    'inclusif',
    'place',
    'occupe',
    'permut',
    'combinaison',
    'arrangement',
    'completer',
    'restant',
  ];

  let hits = 0;
  for (const kw of exercise.protege_challenge.key_concepts_to_refute) {
    const kNorm = normalizeText(kw);
    const words = kNorm.split(/\s+/).filter((w) => w.length >= 3);
    if (words.some((w) => norm.includes(w.slice(0, Math.min(w.length, 6))))) {
      hits += 1;
    }
  }

  const extraHits = conceptBank.filter((stem) => stem.length >= 4 && norm.includes(stem)).length;
  const passed = hits >= 1 || extraHits >= 2;
  const score = passed ? Math.min(1, 0.7 + hits * 0.1) : 0.4;

  if (passed) {
    return {
      exercise_id: exercise.id,
      passed: true,
      score,
      badge_awarded: 'Notion consolidée',
      feedback_fr:
        'Excellente explication ! Tu as clairement identifié le piège et tu saurais l’expliquer à toute la classe. Ce point est ajouté à ton Mémo d’erreurs évitées.',
      memo_saved: true,
    };
  }

  return {
    exercise_id: exercise.id,
    passed: false,
    score,
    badge_awarded: null,
    feedback_fr:
      'Tu y es presque ! Précise dans ta phrase la règle mathématique qui contredit ton camarade (par exemple : rôle de l’ordre, double comptage, remise ou événement contraire).',
    memo_saved: false,
  };
}

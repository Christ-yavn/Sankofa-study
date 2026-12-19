import localCorpusJson from '../data/apc_1d_maths.json';
import { recordLocalEvent, sankofaDb, saveStudentMemo, type WordTiming } from '../db/sankofaDb';
import { evaluateAttemptOffline, evaluateProtegeOffline } from '../engines/offlineTutor';
import type {
  AttemptEvaluation,
  AuthUser,
  CurriculumData,
  Exercise,
  ExplanationWay,
  MotionScene,
  ProtegeEvaluation,
  ReexplainResult,
  StudentContestationRecord,
  UserRole,
  VisualTemplateType,
} from '../types/curriculum';

const API_BASE =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || 'http://localhost:8000';
const DEFAULT_STUDENT_ID = 'STD_KOUADIO_CHRIST';
const AUTH_TOKEN_KEY = 'sankofa_auth_token';
const AUTH_USER_KEY = 'sankofa_auth_user';

export function normalizeUserRole(role?: string | null): UserRole {
  return String(role || 'student').trim().toLowerCase() === 'teacher' ? 'teacher' : 'student';
}

const OFFLINE_SEEDED_USERS: Record<string, AuthUser> = {
  'kouadio christ': {
    id: 1,
    username: 'Kouadio Christ',
    display_name: 'Kouadio Christ',
    role: 'student',
    classe: '1ère D',
    student_id: 'STD_KOUADIO_CHRIST',
  },
  'amani pierre': {
    id: 2,
    username: 'Amani Pierre',
    display_name: 'Amani Pierre',
    role: 'student',
    classe: '1ère D',
    student_id: 'STD_AMANI_PIERRE',
  },
  'prof kouassi': {
    id: 3,
    username: 'Prof Kouassi',
    display_name: 'Prof Kouassi',
    role: 'teacher',
    classe: '1ère D',
    student_id: 'TCH_PROF_KOUASSI',
  },
  'mr kassi franc': {
    id: 4,
    username: 'MR KASSI FRANC',
    display_name: 'MR KASSI FRANC',
    role: 'teacher',
    classe: '1ère D',
    student_id: 'TCH_MR_KASSI_FRANC',
  },
};

export function getStoredAuthToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getStoredAuthUser(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(AUTH_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthUser;
    return { ...parsed, role: normalizeUserRole(parsed.role) };
  } catch {
    return null;
  }
}

export function saveAuthSession(token: string, user: AuthUser): void {
  if (typeof window === 'undefined') return;
  try {
    const normalized: AuthUser = { ...user, role: normalizeUserRole(user.role) };
    window.localStorage.setItem(AUTH_TOKEN_KEY, token);
    window.localStorage.setItem(AUTH_USER_KEY, JSON.stringify(normalized));
  } catch {
    // Ignorer quota storage
  }
}

export function clearAuthSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(AUTH_TOKEN_KEY);
    window.localStorage.removeItem(AUTH_USER_KEY);
  } catch {
    // Ignorer
  }
}

export function getActiveStudentId(): string {
  return getStoredAuthUser()?.student_id || DEFAULT_STUDENT_ID;
}

export function getLessonPdfUrl(chapterId: string): string {
  return `${API_BASE}/api/curriculum/lessons/${encodeURIComponent(chapterId)}/pdf`;
}

export function getOfficialPdfStaticUrl(chapter: { id: string; official_pdf_file?: string }): string {
  if (chapter.official_pdf_file) {
    return `/official_pdfs/${encodeURIComponent(chapter.official_pdf_file)}`;
  }
  return getLessonPdfUrl(chapter.id);
}

const OFFLINE_DEMO_PASSWORD_SHA256 =
  'ef797c8118f02dfb649607dd5d3f8c7623048c9c063d532cc95c5ed7a898a64f';

/** SHA-256 pur JS (UTF-8) compatible HTTPS, HTTP local et environnement de test sans WebCrypto. */
export function sha256Hex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const k = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const h = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const rotr = (n: number, x: number) => (x >>> n) | (x << (32 - n));
  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(7, w[i - 15]) ^ rotr(18, w[i - 15]) ^ (w[i - 15] >>> 3);
      const s1 = rotr(17, w[i - 2]) ^ rotr(19, w[i - 2]) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + S1 + ch + k[i] + w[i]) >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      hh = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }

  return h.map((word) => word.toString(16).padStart(8, '0')).join('');
}

export async function loginUser(
  username: string,
  password: string,
  role: UserRole = 'student'
): Promise<{ ok: boolean; user?: AuthUser; error?: string }> {
  const cleanName = username.trim().replace(/\s+/g, ' ');
  const normalizedRole = normalizeUserRole(role);
  try {
    const res = await fetchWithTimeout(
      `${API_BASE}/api/auth/login`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: cleanName, password, role: normalizedRole }),
      },
      12000
    );
    if (res.ok) {
      const data = (await res.json()) as { token: string; user: AuthUser };
      const normalizedUser: AuthUser = { ...data.user, role: normalizeUserRole(data.user.role) };
      saveAuthSession(data.token, normalizedUser);
      return { ok: true, user: normalizedUser };
    }
    const errData = (await res.json().catch(() => ({}))) as { detail?: string };
    return { ok: false, error: errData.detail || 'Identifiants incorrects.' };
  } catch {
    // Repli hors-ligne par comparaison de hash SHA-256 (zéro mot de passe en clair dans le code source)
    const seeded = OFFLINE_SEEDED_USERS[cleanName.toLowerCase()];
    if (
      seeded &&
      normalizeUserRole(seeded.role) === normalizedRole &&
      sha256Hex(password) === OFFLINE_DEMO_PASSWORD_SHA256
    ) {
      saveAuthSession(`offline_${seeded.student_id.toLowerCase()}`, seeded);
      return { ok: true, user: seeded };
    }
    return {
      ok: false,
      error:
        "Serveur hors-ligne. Vérifie ton rôle (Élève / Professeur) et tes identifiants, ou crée un profil local.",
    };
  }
}

export async function registerUser(
  username: string,
  password: string,
  classe = '1ère D',
  role: UserRole = 'student'
): Promise<{ ok: boolean; user?: AuthUser; error?: string }> {
  const cleanName = username.trim().replace(/\s+/g, ' ');
  const normalizedRole = normalizeUserRole(role);
  try {
    const res = await fetchWithTimeout(
      `${API_BASE}/api/auth/register`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: cleanName, password, classe, role: normalizedRole }),
      },
      12000
    );
    if (res.ok) {
      const data = (await res.json()) as { token: string; user: AuthUser };
      const normalizedUser: AuthUser = { ...data.user, role: normalizeUserRole(data.user.role) };
      saveAuthSession(data.token, normalizedUser);
      return { ok: true, user: normalizedUser };
    }
    const errData = (await res.json().catch(() => ({}))) as { detail?: string };
    return { ok: false, error: errData.detail || "Impossible de créer le compte." };
  } catch {
    const prefix = normalizedRole === 'teacher' ? 'TCH' : 'STD';
    const localUser: AuthUser = {
      username: cleanName,
      display_name: cleanName,
      role: normalizedRole,
      classe,
      student_id: `${prefix}_${cleanName.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}`,
    };
    saveAuthSession(`offline_local_${normalizedRole}`, localUser);
    return { ok: true, user: localUser };
  }
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  const token = getStoredAuthToken();
  const cached = getStoredAuthUser();
  if (!token) return null;
  if (token.startsWith('offline_')) return cached;

  try {
    const res = await fetchWithTimeout(
      `${API_BASE}/api/auth/me`,
      { method: 'GET', headers: { Authorization: `Bearer ${token}` } },
      8000
    );
    if (res.ok) {
      const data = (await res.json()) as { user: AuthUser };
      const normalizedUser: AuthUser = { ...data.user, role: normalizeUserRole(data.user.role) };
      saveAuthSession(token, normalizedUser);
      return normalizedUser;
    }
    if (res.status === 401) {
      clearAuthSession();
      return null;
    }
  } catch {
    return cached;
  }
  return cached;
}

export async function logoutUser(): Promise<void> {
  const token = getStoredAuthToken();
  clearAuthSession();
  if (!token || token.startsWith('offline_')) return;
  try {
    await fetchWithTimeout(
      `${API_BASE}/api/auth/logout`,
      { method: 'POST', headers: { Authorization: `Bearer ${token}` } },
      2500
    );
  } catch {
    // Ignorer hors-ligne
  }
}

export async function downloadLessonPdf(
  chapterId: string,
  filename?: string,
  officialPdfFile?: string
): Promise<boolean> {
  const candidates = officialPdfFile
    ? [`/official_pdfs/${encodeURIComponent(officialPdfFile)}`, getLessonPdfUrl(chapterId)]
    : [getLessonPdfUrl(chapterId)];

  for (const candidateUrl of candidates) {
    try {
      const res = await fetchWithTimeout(candidateUrl, { method: 'GET' }, 6000);
      if (res.ok && (res.headers.get('content-type') || '').includes('application/pdf')) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename || officialPdfFile || `Sankofa_Cours_${chapterId}_1ereD.pdf`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
        return true;
      }
    } catch {
      // Essayer la source suivante
    }
  }
  return false;
}
const KEEP_ALIVE_INTERVAL_MS = 9 * 60 * 1000;

export const localCurriculum = localCorpusJson as unknown as CurriculumData;

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 4000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Keep-alive silencieux anti-veille Render : appelle GET /ping toutes les 9 minutes
 * tant que l'onglet est ouvert et que le navigateur est en ligne.
 */
export function startBackendKeepAlive(): () => void {
  if (typeof window === 'undefined') {
    return () => undefined;
  }

  const sendPing = () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    void fetchWithTimeout(`${API_BASE}/ping`, { method: 'GET' }, 3000).catch(() => {
      // Silencieux hors-ligne
    });
  };

  sendPing();
  const timerId = window.setInterval(sendPing, KEEP_ALIVE_INTERVAL_MS);
  return () => window.clearInterval(timerId);
}

/** Charge le corpus depuis l'API si disponible, sinon utilise immédiatement le bundle hors-ligne. */
export async function fetchCurriculumResilient(): Promise<CurriculumData> {
  try {
    const res = await fetchWithTimeout(`${API_BASE}/api/curriculum`, { method: 'GET' }, 2500);
    if (res.ok) {
      return (await res.json()) as CurriculumData;
    }
  } catch {
    // Repli silencieux sur le corpus embarqué 100 % hors-ligne
  }
  return localCurriculum;
}

/** Récupère les contestations (et éventuelles réponses du professeur) pour l'élève actif. */
export async function fetchStudentContestationsResilient(): Promise<StudentContestationRecord[]> {
  try {
    const res = await fetchWithTimeout(
      `${API_BASE}/api/student/${getActiveStudentId()}/profile`,
      { method: 'GET' },
      3000
    );
    if (res.ok) {
      const data = (await res.json()) as { contestations?: StudentContestationRecord[] };
      return Array.isArray(data.contestations) ? data.contestations : [];
    }
  } catch {
    // Mode hors-ligne
  }
  return [];
}

/** Récupère la progression sauvegardée d'un élève depuis le backend SQLite (fusionnée ensuite avec Dexie). */
export async function fetchStudentProgressResilient(
  studentId: string
): Promise<Record<string, { nodeId: string; videoCompleted: boolean; thermometerPassed: boolean; tdCompleted: boolean; protegeConsolidated?: boolean; lastUpdatedAt: number }>> {
  try {
    const res = await fetchWithTimeout(
      `${API_BASE}/api/student/${encodeURIComponent(studentId)}/progress`,
      { method: 'GET' },
      3000
    );
    if (res.ok) {
      const data = (await res.json()) as {
        progress?: Record<string, { nodeId: string; videoCompleted: boolean; thermometerPassed: boolean; tdCompleted: boolean; protegeConsolidated?: boolean; lastUpdatedAt: number }>;
      };
      return data.progress ?? {};
    }
  } catch {
    // Mode hors-ligne
  }
  return {};
}

/** Sauvegarde la progression d'une sous-section dans SQLite pour l'élève actif. */
export async function saveStudentProgressResilient(
  studentId: string,
  nodeId: string,
  patch: { videoCompleted?: boolean; thermometerPassed?: boolean; tdCompleted?: boolean; protegeConsolidated?: boolean }
): Promise<void> {
  try {
    await fetchWithTimeout(
      `${API_BASE}/api/student/${encodeURIComponent(studentId)}/progress`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nodeId, ...patch }),
      },
      3000
    );
  } catch {
    // Sauvegardé localement dans Dexie
  }
}

/** Envoie silencieusement le résultat du Thermomètre d'Illusion au backend + journal local. */
export async function submitThermometerResilient(
  nodeId: string,
  selectedIndex: number,
  responseTimeSec: number
): Promise<void> {
  await recordLocalEvent('THERMOMETER_CHECK', nodeId, { selectedIndex, responseTimeSec });
  try {
    await fetchWithTimeout(
      `${API_BASE}/api/student/${getActiveStudentId()}/thermometer`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          node_id: nodeId,
          selected_index: selectedIndex,
          response_time_sec: responseTimeSec,
        }),
      },
      3000
    );
  } catch {
    // Sauvegardé dans pendingEvents pour synchronisation ultérieure
  }
}

/** Soumet une tentative d'exercice au tuteur (API backend -> bascule transparente offlineTutor.ts). */
export async function submitAttemptResilient(
  exercise: Exercise,
  studentResponse: string,
  hintLevel: number,
  consecutiveFailures: number
): Promise<AttemptEvaluation> {
  try {
    const res = await fetchWithTimeout(
      `${API_BASE}/api/tutor/submit-attempt`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          student_id: getActiveStudentId(),
          exercise_id: exercise.id,
          student_response: studentResponse,
          hint_level: Math.min(3, Math.max(1, hintLevel)),
          device_id: 'sankofa-pwa-local',
        }),
      },
      4500
    );
    if (res.ok) {
      const data = (await res.json()) as {
        exercise_id: string;
        diagnostic: {
          is_correct: boolean;
          cheat_attempt: boolean;
          hint_level: number;
          diagnosis_fr: string;
        };
        tutor_reply: string;
        recommendation?: {
          target_node_id: string;
          action: 'continue' | 'remediate_way_2' | 'review_spaced' | 'advance';
          reason_simple_fr: string;
        };
        protege_challenge?: Exercise['protege_challenge'] | null;
      };

      const evaluation: AttemptEvaluation = {
        exercise_id: data.exercise_id,
        is_correct: data.diagnostic.is_correct,
        cheat_attempt: data.diagnostic.cheat_attempt,
        hint_level: data.diagnostic.hint_level,
        tutor_reply: data.tutor_reply,
        error_summary_fr: data.diagnostic.is_correct ? null : data.diagnostic.diagnosis_fr,
        recommendation: data.recommendation ?? null,
        protege_challenge: data.protege_challenge ?? (data.diagnostic.is_correct ? exercise.protege_challenge : null),
      };
      await recordLocalEvent('ATTEMPT_SUBMITTED', exercise.id, {
        is_correct: evaluation.is_correct,
        cheat_attempt: evaluation.cheat_attempt,
      });
      return evaluation;
    }
  } catch {
    // Repli silencieux 100 % autonome
  }

  const offlineEval = evaluateAttemptOffline(
    exercise,
    studentResponse,
    hintLevel,
    consecutiveFailures
  );
  await recordLocalEvent('ATTEMPT_SUBMITTED', exercise.id, {
    is_correct: offlineEval.is_correct,
    cheat_attempt: offlineEval.cheat_attempt,
    offline: true,
  });
  return offlineEval;
}

/** Évalue le défi Effet Protégé (API backend -> bascule offline + sauvegarde Mémo Dexie). */
export async function submitProtegeResilient(
  exercise: Exercise,
  refutationText: string,
  trapAvoidedFr: string
): Promise<ProtegeEvaluation> {
  let result: ProtegeEvaluation | null = null;
  try {
    const res = await fetchWithTimeout(
      `${API_BASE}/api/tutor/protege`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          student_id: getActiveStudentId(),
          exercise_id: exercise.id,
          refutation_text: refutationText,
        }),
      },
      4500
    );
    if (res.ok) {
      result = (await res.json()) as ProtegeEvaluation;
    }
  } catch {
    // Repli hors-ligne
  }

  if (!result) {
    result = evaluateProtegeOffline(exercise, refutationText);
  }

  await recordLocalEvent('PROTEGE_SUBMITTED', exercise.id, {
    passed: result.passed,
    refutation_text: refutationText,
  });

  if (result.passed) {
    await saveStudentMemo(
      {
        exerciseId: exercise.id,
        nodeId: exercise.node_id,
        exerciseTitle: exercise.title,
        trapAvoidedFr: trapAvoidedFr || exercise.protege_challenge.classmate_claim_fr,
        studentExplanationFr: refutationText.trim(),
        badge: result.badge_awarded || 'Notion consolidée',
      },
      getActiveStudentId()
    );
  }

  return result;
}

/** Enregistre une contestation élève (API backend + persistance locale Dexie). */
export async function submitContestationResilient(
  targetNodeId: string,
  reasonFr: string
): Promise<{ ok: boolean; messageFr: string }> {
  const cleanReason = reasonFr.trim() || "Je préfère continuer sans revoir cette partie.";
  await recordLocalEvent('STUDENT_CONTESTATION', targetNodeId, { reason_fr: cleanReason });

  try {
    const res = await fetchWithTimeout(
      `${API_BASE}/api/tutor/contest`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          student_id: getActiveStudentId(),
          target_node_id: targetNodeId,
          reason_fr: cleanReason,
          requested_action: 're_evaluate',
        }),
      },
      3500
    );
    if (res.ok) {
      const data = (await res.json()) as { message_fr?: string };
      return {
        ok: true,
        messageFr: data.message_fr || 'Ton signalement a bien été enregistré pour ton professeur.',
      };
    }
  } catch {
    // Sauvegardé localement dans Dexie
  }

  return {
    ok: true,
    messageFr: 'Ton signalement a été sauvegardé sur cet appareil et sera transmis à ton professeur.',
  };
}

/** Extrait le texte reconnu depuis la réponse `/api/multimodal/asr` (Kaggle ou fallback). */
export function extractAsrTranscript(data: {
  normalized_text?: string;
  raw_text?: string;
  text?: string;
  transcript?: string;
}): string {
  return (data.normalized_text || data.raw_text || data.text || data.transcript || '').trim();
}

/** Extrait le texte/LaTeX reconnu depuis la réponse `/api/multimodal/ocr` (Kaggle ou fallback). */
export function extractOcrText(data: {
  transcription_latex?: string;
  text?: string;
  recognized_text?: string;
}): string {
  return (data.transcription_latex || data.text || data.recognized_text || '').trim();
}

/** Transcrit une note vocale via /api/multimodal/asr (retourne offline=true si indisponible). */
export async function transcribeAudioResilient(
  audioBlob: Blob,
  chapterContext: string
): Promise<{ ok: boolean; text: string; offline: boolean; message?: string }> {
  try {
    const form = new FormData();
    const ext = audioBlob.type.includes('mp4')
      ? 'm4a'
      : audioBlob.type.includes('ogg')
      ? 'ogg'
      : 'webm';
    form.append('audio', audioBlob, `note_vocale.${ext}`);
    form.append('context', chapterContext);
    const res = await fetchWithTimeout(
      `${API_BASE}/api/multimodal/asr`,
      { method: 'POST', body: form },
      25000
    );
    if (res.ok) {
      const data = (await res.json()) as {
        normalized_text?: string;
        raw_text?: string;
        text?: string;
        transcript?: string;
        status?: string;
        message?: string;
      };
      const text = extractAsrTranscript(data);
      if (text && data.status !== 'offline_fallback') {
        return { ok: true, text, offline: false };
      }
      if (data.message) {
        return { ok: false, text: '', offline: false, message: data.message };
      }
    }
  } catch {
    // Réseau coupé ou délai dépassé
  }
  return { ok: false, text: '', offline: true };
}

/** Analyse une photo de cahier via /api/multimodal/ocr ; si hors-ligne, file locale Dexie. */
export async function recognizePhotoResilient(
  imageFile: File | Blob,
  exerciseId: string
): Promise<{ ok: boolean; text: string; offline: boolean; message?: string }> {
  try {
    const form = new FormData();
    const fname = imageFile instanceof File && imageFile.name ? imageFile.name : 'cahier.jpg';
    form.append('image', imageFile, fname);
    const res = await fetchWithTimeout(
      `${API_BASE}/api/multimodal/ocr`,
      { method: 'POST', body: form },
      32000
    );
    if (res.ok) {
      const data = (await res.json()) as {
        transcription_latex?: string;
        text?: string;
        recognized_text?: string;
        status?: string;
        message?: string;
      };
      const text = extractOcrText(data);
      if (text && data.status !== 'offline_fallback' && data.status !== 'queued_offline') {
        return { ok: true, text, offline: false };
      }
      if (data.message) {
        return { ok: false, text: '', offline: false, message: data.message };
      }
    }
  } catch {
    // Serveur OCR indisponible -> mise en file locale
  }

  await recordLocalEvent('OFFLINE_PHOTO_QUEUED', exerciseId, {
    filename: imageFile instanceof File ? imageFile.name : 'cahier.jpg',
    size_bytes: imageFile.size,
    mime_type: imageFile.type,
  });
  return { ok: false, text: '', offline: true };
}

/** Télécharge le Mémo PDF depuis le backend si joignable, sinon retourne false (repli window.print()). */
export async function downloadStudentMemoPdf(): Promise<boolean> {
  try {
    const res = await fetchWithTimeout(
      `${API_BASE}/api/student/${getActiveStudentId()}/memo/pdf`,
      { method: 'GET' },
      5000
    );
    if (res.ok && (res.headers.get('content-type') || '').includes('application/pdf')) {
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'mon_memo_sankofa_1ereD.pdf';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      return true;
    }
  } catch {
    // Repli impression navigateur
  }
  return false;
}

function buildFallbackWayResult(
  curriculum: CurriculumData,
  nodeId: string,
  mode: Exclude<ExplanationWay, 'way_1_official'>
): ReexplainResult {
  const capsule = curriculum.motion_capsules[nodeId];
  const analogies = capsule?.fallback_analogies ?? [];
  const chosen = mode === 'way_2_analogy' ? analogies[0] : analogies[1] ?? analogies[0];
  const visualType: VisualTemplateType = mode === 'way_2_analogy' ? 'LIFE_ANALOGY' : 'STEP_FORMULA';
  const explanation =
    chosen?.explanation_fr ?? 'Reprenons cette notion avec un exemple plus simple.';
  const title =
    chosen?.title ??
    (mode === 'way_2_analogy' ? 'Autre exemple concret' : 'Petits nombres (n=3, p=2)');

  const scenes: MotionScene[] = [
    {
      scene_id: `${nodeId}_${mode}_S1`,
      start_sec: 0,
      end_sec: 22,
      visual_type: visualType,
      props: {
        scenario: title,
        mode,
        n: 3,
        p: 2,
        formula_latex:
          nodeId === 'L2_V1'
            ? '\\text{Card}(A \\cup B) = 2 + 2 - 1 = 3'
            : nodeId === 'L2_V2'
            ? 'A_3^2 = 3 \\times 2 = 6 \\quad ; \\quad 3^2 = 9'
            : nodeId === 'L2_V3'
            ? 'C_3^2 = \\frac{3 \\times 2}{2!} = 3'
            : nodeId === 'L5_V1'
            ? 'P(\\text{bon code}) = \\frac{1}{3!} = \\frac{1}{6}'
            : nodeId === 'L5_V2'
            ? 'P(A \\cup B) = \\frac{2}{3} + \\frac{2}{3} - \\frac{1}{3} = 1'
            : 'P(\\text{couple}) = \\frac{1}{C_3^2} = \\frac{1}{3}',
        steps: [title, explanation],
        sliders: [
          { name: 'n', label: 'Objets n', min: 2, max: 5, default: 3 },
          { name: 'p', label: 'Choisis p', min: 1, max: 3, default: 2 },
        ],
      },
      narration_fr: explanation,
      narration_simple_fr: explanation,
      subtitles: [{ t_start: 0, t_end: 22, text: explanation }],
    },
  ];

  return { node_id: nodeId, mode, title, explanation_fr: explanation, scenes };
}

/** Récupère une explication alternative (Façon 2 ou 3) : cache Dexie -> API -> repli hors-ligne immédiat. */
export async function fetchReexplanationResilient(
  curriculum: CurriculumData,
  nodeId: string,
  mode: Exclude<ExplanationWay, 'way_1_official'>,
  studentConfusion = ''
): Promise<ReexplainResult> {
  const cacheKey = `${nodeId}:${mode}`;
  try {
    const cached = await sankofaDb.cachedAnalogies.get(cacheKey);
    if (cached) {
      return {
        node_id: cached.nodeId,
        mode,
        title: cached.title,
        explanation_fr: cached.explanationFr,
        scenes: cached.scenes,
      };
    }
  } catch {
    // Continuer sans cache IndexedDB
  }

  try {
    const res = await fetchWithTimeout(
      `${API_BASE}/api/capsules/reexplain`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          node_id: nodeId,
          mode,
          student_confusion: studentConfusion,
        }),
      },
      4500
    );
    if (res.ok) {
      const data = (await res.json()) as {
        node_id: string;
        title: string;
        explanation_fr: string;
        scenes: Array<{
          scene_id: string;
          visual_type: VisualTemplateType;
          props: Record<string, unknown>;
          narration_fr: string;
          narration_simple_fr: string;
        }>;
      };
      const mappedScenes: MotionScene[] = data.scenes.map((sc, idx) => ({
        scene_id: sc.scene_id,
        start_sec: idx * 20,
        end_sec: (idx + 1) * 20,
        visual_type: sc.visual_type,
        props: sc.props ?? {},
        narration_fr: sc.narration_fr,
        narration_simple_fr: sc.narration_simple_fr,
        subtitles: [{ t_start: idx * 20, t_end: (idx + 1) * 20, text: sc.narration_fr }],
      }));
      const result: ReexplainResult = {
        node_id: nodeId,
        mode,
        title: data.title,
        explanation_fr: data.explanation_fr,
        scenes: mappedScenes,
      };
      try {
        await sankofaDb.cachedAnalogies.put({
          cacheKey,
          nodeId,
          mode,
          title: result.title,
          explanationFr: result.explanation_fr,
          scenes: result.scenes,
          cachedAt: Date.now(),
        });
      } catch {
        // Ignorer
      }
      return result;
    }
  } catch {
    // Repli silencieux hors-ligne
  }

  const fallback = buildFallbackWayResult(curriculum, nodeId, mode);
  try {
    await sankofaDb.cachedAnalogies.put({
      cacheKey,
      nodeId,
      mode,
      title: fallback.title,
      explanationFr: fallback.explanation_fr,
      scenes: fallback.scenes,
      cachedAt: Date.now(),
    });
  } catch {
    // Ignorer
  }
  return fallback;
}

function simpleHash(str: string): string {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return `tts_${Math.abs(h).toString(36)}`;
}

/** Voix off hybride : cache IndexedDB -> Piper TTS backend -> repli instantané Web Speech API fr-FR. */
export async function fetchTtsAudioBlob(text: string): Promise<Blob | null> {
  const hash = simpleHash(text);
  try {
    const cached = await sankofaDb.cachedAudio.get(hash);
    if (cached) {
      return cached.blob;
    }
  } catch {
    // Continuer
  }

  try {
    const res = await fetchWithTimeout(
      `${API_BASE}/api/multimodal/tts`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      },
      3000
    );
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('audio/wav')) {
      const blob = await res.blob();
      try {
        await sankofaDb.cachedAudio.put({ textHash: hash, blob, cachedAt: Date.now() });
      } catch {
        // Ignorer
      }
      return blob;
    }
  } catch {
    // Bascule silencieuse sur Web Speech API
  }
  return null;
}

export type TtsVoiceId = 'olin' | 'vivienne' | 'denise' | 'henri';

export interface SyncedTtsResult {
  blob: Blob;
  durationMs: number;
  wordTimings: WordTiming[];
  voiceLabel: string;
  engine: string;
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

/**
 * Voix neurale française chaleureuse avec horodatage mot-à-mot :
 * 1. Cache IndexedDB local (latence 0 ms, 100 % hors-ligne après la 1re écoute)
 * 2. Backend Edge Neural TTS (/api/multimodal/tts/synced) avec WordBoundary
 * 3. Repli transparent sur Piper TTS (/api/multimodal/tts) puis Web Speech API fr-FR
 */
export async function fetchSyncedTts(
  text: string,
  voice: TtsVoiceId = 'olin'
): Promise<SyncedTtsResult | null> {
  const hash = simpleHash(`${voice}:${text}`);
  try {
    const cached = await sankofaDb.cachedAudio.get(hash);
    if (cached && cached.blob) {
      return {
        blob: cached.blob,
        durationMs: cached.durationMs ?? 0,
        wordTimings: cached.wordTimings ?? [],
        voiceLabel: cached.voiceLabel ?? 'Voix neurale',
        engine: 'indexeddb_cache',
      };
    }
  } catch {
    // Continuer sans cache
  }

  try {
    const res = await fetchWithTimeout(
      `${API_BASE}/api/multimodal/tts/synced`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voice }),
      },
      7500
    );
    if (res.ok) {
      const data = (await res.json()) as {
        status?: string;
        engine?: string;
        voice_label?: string;
        mime_type?: string;
        audio_base64?: string;
        duration_ms?: number;
        word_timings?: WordTiming[];
      };
      if (data.status === 'ok' && data.audio_base64) {
        const blob = base64ToBlob(data.audio_base64, data.mime_type || 'audio/mpeg');
        const durationMs = Number(data.duration_ms ?? 0);
        const wordTimings = Array.isArray(data.word_timings) ? data.word_timings : [];
        const voiceLabel = data.voice_label || 'Voix neurale';
        try {
          await sankofaDb.cachedAudio.put({
            textHash: hash,
            blob,
            durationMs,
            wordTimings,
            voiceLabel,
            cachedAt: Date.now(),
          });
        } catch {
          // Ignorer
        }
        return {
          blob,
          durationMs,
          wordTimings,
          voiceLabel,
          engine: data.engine || 'edge_neural_tts',
        };
      }
    }
  } catch {
    // Bascule silencieuse sur Piper ou Web Speech API
  }

  const legacyWav = await fetchTtsAudioBlob(text);
  if (legacyWav) {
    return {
      blob: legacyWav,
      durationMs: 0,
      wordTimings: [],
      voiceLabel: 'Voix locale',
      engine: 'piper_tts',
    };
  }
  return null;
}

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
  VisualTemplateType,
} from '../types/curriculum';

const API_BASE =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || 'http://localhost:8000';
const DEFAULT_STUDENT_ID = 'STD_KOUADIO_CHRIST';
const AUTH_TOKEN_KEY = 'sankofa_auth_token';
const AUTH_USER_KEY = 'sankofa_auth_user';

const OFFLINE_SEEDED_USERS: Record<string, AuthUser> = {
  'kouadio christ': {
    id: 1,
    username: 'Kouadio Christ',
    display_name: 'Kouadio Christ',
    role: 'STUDENT',
    classe: '1ère D',
    student_id: 'STD_KOUADIO_CHRIST',
  },
  'amani pierre': {
    id: 2,
    username: 'Amani Pierre',
    display_name: 'Amani Pierre',
    role: 'STUDENT',
    classe: '1ère D',
    student_id: 'STD_AMANI_PIERRE',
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
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export function saveAuthSession(token: string, user: AuthUser): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AUTH_TOKEN_KEY, token);
    window.localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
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

export async function loginUser(
  username: string,
  password: string
): Promise<{ ok: boolean; user?: AuthUser; error?: string }> {
  const cleanName = username.trim().replace(/\s+/g, ' ');
  try {
    const res = await fetchWithTimeout(
      `${API_BASE}/api/auth/login`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: cleanName, password }),
      },
      4500
    );
    if (res.ok) {
      const data = (await res.json()) as { token: string; user: AuthUser };
      saveAuthSession(data.token, data.user);
      return { ok: true, user: data.user };
    }
    const errData = (await res.json().catch(() => ({}))) as { detail?: string };
    return { ok: false, error: errData.detail || 'Identifiants incorrects.' };
  } catch {
    // Repli hors-ligne pour les comptes élèves réels (Kouadio Christ et Amani Pierre)
    const seeded = OFFLINE_SEEDED_USERS[cleanName.toLowerCase()];
    if (seeded && password === '12345678') {
      saveAuthSession(`offline_${seeded.student_id.toLowerCase()}`, seeded);
      return { ok: true, user: seeded };
    }
    return {
      ok: false,
      error: "Serveur hors-ligne. Utilise Kouadio Christ ou Amani Pierre (mot de passe 12345678).",
    };
  }
}

export async function registerUser(
  username: string,
  password: string,
  classe = '1ère D'
): Promise<{ ok: boolean; user?: AuthUser; error?: string }> {
  const cleanName = username.trim().replace(/\s+/g, ' ');
  try {
    const res = await fetchWithTimeout(
      `${API_BASE}/api/auth/register`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: cleanName, password, classe }),
      },
      4500
    );
    if (res.ok) {
      const data = (await res.json()) as { token: string; user: AuthUser };
      saveAuthSession(data.token, data.user);
      return { ok: true, user: data.user };
    }
    const errData = (await res.json().catch(() => ({}))) as { detail?: string };
    return { ok: false, error: errData.detail || "Impossible de créer le compte." };
  } catch {
    const localUser: AuthUser = {
      username: cleanName,
      display_name: cleanName,
      role: 'STUDENT',
      classe,
      student_id: `STD_${cleanName.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}`,
    };
    saveAuthSession('offline_local_token', localUser);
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
      3000
    );
    if (res.ok) {
      const data = (await res.json()) as { user: AuthUser };
      saveAuthSession(token, data.user);
      return data.user;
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
): Promise<{ ok: boolean; text: string; offline: boolean }> {
  try {
    const form = new FormData();
    const ext = audioBlob.type.includes('ogg') ? 'ogg' : 'webm';
    form.append('audio', audioBlob, `note_vocale.${ext}`);
    form.append('context', chapterContext);
    const res = await fetchWithTimeout(
      `${API_BASE}/api/multimodal/asr`,
      { method: 'POST', body: form },
      12000
    );
    if (res.ok) {
      const data = (await res.json()) as {
        normalized_text?: string;
        raw_text?: string;
        text?: string;
        transcript?: string;
        status?: string;
      };
      const text = extractAsrTranscript(data);
      if (text && data.status !== 'offline_fallback') {
        return { ok: true, text, offline: false };
      }
    }
  } catch {
    // Bascule vers reconnaissance locale ou clavier
  }
  return { ok: false, text: '', offline: true };
}

/** Analyse une photo de cahier via /api/multimodal/ocr ; si hors-ligne, file locale Dexie. */
export async function recognizePhotoResilient(
  imageFile: File,
  exerciseId: string
): Promise<{ ok: boolean; text: string; offline: boolean }> {
  try {
    const form = new FormData();
    form.append('image', imageFile, imageFile.name || 'cahier.jpg');
    const res = await fetchWithTimeout(
      `${API_BASE}/api/multimodal/ocr`,
      { method: 'POST', body: form },
      15000
    );
    if (res.ok) {
      const data = (await res.json()) as {
        transcription_latex?: string;
        text?: string;
        recognized_text?: string;
        status?: string;
      };
      const text = extractOcrText(data);
      if (text && data.status !== 'offline_fallback' && data.status !== 'queued_offline') {
        return { ok: true, text, offline: false };
      }
    }
  } catch {
    // Serveur OCR indisponible -> mise en file locale
  }

  await recordLocalEvent('OFFLINE_PHOTO_QUEUED', exerciseId, {
    filename: imageFile.name,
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

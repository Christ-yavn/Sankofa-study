import syntheticClassJson from '../data/synthetic_class_80.json';
import { localCurriculum } from './client';
import { recordLocalEvent, sankofaDb } from '../db/sankofaDb';
import type { StudentContestationRecord } from '../types/curriculum';

const API_BASE =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || 'http://localhost:8000';

export const NODES_ORDER = ['L2_V1', 'L2_V2', 'L2_V3', 'L5_V1', 'L5_V2', 'L5_V3'] as const;

export type TeacherScope = 'simulation' | 'real';

/** Détermine si le professeur connecté voit la simulation (Prof Kouassi) ou les vrais comptes élèves (MR KASSI FRANC). */
export function getTeacherScope(user?: { username?: string | null; student_id?: string | null } | null): TeacherScope {
  const sid = String(user?.student_id || '').trim().toUpperCase();
  const uname = String(user?.username || '').trim().toLowerCase();
  if (sid === 'TCH_PROF_KOUASSI' || uname === 'prof kouassi' || uname.includes('test')) {
    return 'simulation';
  }
  return 'real';
}

export interface SyntheticStudentItem {
  student_id: string;
  display_name?: string;
  completed_modules_count?: number;
  is_synthetic: boolean;
  zone: 'urbain' | 'rural';
  mean_mastery: number;
  dropout_risk: string;
  cluster_id: number;
  recommended_remediation_node: string;
  risk_signals?: string[];
  bkt_vectors?: Record<string, { alpha: number; beta: number; p_mastery: number }>;
}

export interface ClusterSummary {
  cluster_id: number;
  label: string;
  pedagogical_focus: string;
  student_count: number;
  mean_mastery: number;
  weakest_node_id: string;
  node_averages: Record<string, number>;
  student_ids: string[];
}

export interface TeacherOverrideItem {
  entity_id: string;
  action: 'VALIDATE' | 'EDIT' | 'INVALIDATE';
  status?: 'VALIDATED_BY_TEACHER' | 'EDITED_BY_TEACHER' | 'INVALIDATED_BY_TEACHER';
  content_fr: string;
  teacher_note: string;
  updated_at?: string | number;
}

export interface ActiveStudentLive {
  student_id: string;
  display_name?: string;
  completed_modules_count?: number;
  classe: string;
  zone: string;
  mean_mastery: number;
  dropout_risk: string;
  recommended_remediation_node: string;
  badges: string[];
  memos_count: number;
  nodes_detailed: Record<string, { node_id: string; p_mastery: number; consecutive_failures?: number }>;
  updated_at: number;
}

export interface RecentAttemptLive {
  event_id: string;
  entity_type: string;
  exercise_id: string;
  student_id: string;
  student_response: string;
  is_correct: boolean | null;
  error_code: string | null;
  root_cause_node_id: string | null;
  cheat_attempt: boolean;
  diagnosis_fr: string;
  tutor_reply: string;
  ai_source: string;
  protege_passed?: boolean | null;
  protege_refutation?: string;
  created_at: number;
}

export interface LiveActivityData {
  active_students: ActiveStudentLive[];
  recent_attempts: RecentAttemptLive[];
  contestations: StudentContestationRecord[];
  pending_contestations_count: number;
  active_overrides_count: number;
  source: 'backend' | 'offline_local';
}

export interface ClassOverviewData {
  is_synthetic: boolean;
  student_count: number;
  zone_distribution: { urbain: number; rural: number };
  heatmap: Record<string, { mean_mastery: number; below_50_count: number; mastered_count: number }>;
  clusters: ClusterSummary[];
  at_risk_count: number;
  students: SyntheticStudentItem[];
  teacher_overrides: TeacherOverrideItem[];
  conflict_audit_log: Array<Record<string, unknown>>;
  student_contestations: Array<Record<string, unknown>>;
  active_students_count?: number;
  pending_contestations_count?: number;
  source: 'backend' | 'offline_local';
}

const CLUSTER_META: Array<[string, string]> = [
  [
    'Îlot 1 — Consolidation des bases',
    'Renforcer Ensembles/Cardinal (L2_V1) et Arrangements (L2_V2) avant les combinaisons.',
  ],
  [
    'Îlot 2 — Maîtrise des tirages',
    'Distinguer tirage simultané (C_n^p), sans remise (A_n^p) et avec remise (n^p).',
  ],
  [
    'Îlot 3 — Transition Probabilités',
    "Fiabiliser P(A∪B), l'événement contraire et la modélisation de l'univers Ω.",
  ],
  [
    'Îlot 4 — Approfondissement Bac',
    'Résoudre des situations complexes combinant équiprobabilité et dénombrement (L5_V3).',
  ],
];

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 15000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** Calcul local déterministe en 4 îlots de niveau si le backend FastAPI est hors-ligne. */
export function buildOfflineClassOverview(): ClassOverviewData {
  const raw = syntheticClassJson as unknown as {
    students: Array<{
      student_id: string;
      is_synthetic: boolean;
      zone: 'urbain' | 'rural';
      mean_mastery: number;
      dropout_risk: string;
      risk_signals: string[];
      recommended_remediation_node: string;
      bkt_vectors: Record<string, { alpha: number; beta: number; p_mastery: number }>;
    }>;
  };

  const sorted = [...raw.students].sort((a, b) => a.mean_mastery - b.mean_mastery);
  const perCluster = Math.ceil(sorted.length / 4);

  const clusterAssignment: Record<string, number> = {};
  const clusters: ClusterSummary[] = [0, 1, 2, 3].map((idx) => {
    const members = sorted.slice(idx * perCluster, (idx + 1) * perCluster);
    for (const m of members) clusterAssignment[m.student_id] = idx + 1;

    const nodeAverages: Record<string, number> = {};
    for (const nid of NODES_ORDER) {
      const avg =
        members.reduce((acc, st) => acc + (st.bkt_vectors[nid]?.p_mastery ?? 0.5), 0) /
        Math.max(1, members.length);
      nodeAverages[nid] = Number(avg.toFixed(4));
    }
    const weakest = [...NODES_ORDER].sort((a, b) => nodeAverages[a] - nodeAverages[b])[0];
    const meanMastery =
      members.reduce((acc, st) => acc + st.mean_mastery, 0) / Math.max(1, members.length);

    return {
      cluster_id: idx + 1,
      label: CLUSTER_META[idx][0],
      pedagogical_focus: CLUSTER_META[idx][1],
      student_count: members.length,
      mean_mastery: Number(meanMastery.toFixed(4)),
      weakest_node_id: weakest,
      node_averages: nodeAverages,
      student_ids: members.map((m) => m.student_id),
    };
  });

  const heatmap: ClassOverviewData['heatmap'] = {};
  for (const nid of NODES_ORDER) {
    const vals = raw.students.map((s) => s.bkt_vectors[nid]?.p_mastery ?? 0.5);
    heatmap[nid] = {
      mean_mastery: Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(4)),
      below_50_count: vals.filter((v) => v < 0.5).length,
      mastered_count: vals.filter((v) => v >= 0.72).length,
    };
  }

  const students: SyntheticStudentItem[] = raw.students.map((st) => ({
    student_id: st.student_id,
    is_synthetic: true,
    zone: st.zone,
    mean_mastery: st.mean_mastery,
    dropout_risk: st.dropout_risk.toUpperCase(),
    cluster_id: clusterAssignment[st.student_id] ?? 1,
    recommended_remediation_node: st.recommended_remediation_node,
    risk_signals: st.risk_signals,
    bkt_vectors: st.bkt_vectors,
  }));

  return {
    is_synthetic: true,
    student_count: students.length,
    zone_distribution: {
      urbain: students.filter((s) => s.zone === 'urbain').length,
      rural: students.filter((s) => s.zone === 'rural').length,
    },
    heatmap,
    clusters,
    at_risk_count: students.filter((s) => s.dropout_risk === 'HIGH').length,
    students,
    teacher_overrides: [],
    conflict_audit_log: [],
    student_contestations: [],
    source: 'offline_local',
  };
}

export async function fetchClassOverviewResilient(
  scope: TeacherScope = 'simulation'
): Promise<ClassOverviewData> {
  try {
    const res = await fetchWithTimeout(
      `${API_BASE}/api/teacher/class-overview?scope=${encodeURIComponent(scope)}`,
      { method: 'GET' },
      15000
    );
    if (res.ok) {
      const data = (await res.json()) as Omit<ClassOverviewData, 'source'>;
      return { ...data, source: 'backend' };
    }
  } catch {
    // Repli local 100 % hors-ligne
  }
  if (scope === 'real') {
    return {
      is_synthetic: false,
      student_count: 0,
      zone_distribution: { urbain: 0, rural: 0 },
      heatmap: Object.fromEntries(
        NODES_ORDER.map((nid) => [nid, { mean_mastery: 0, below_50_count: 0, mastered_count: 0 }])
      ),
      clusters: [],
      at_risk_count: 0,
      students: [],
      teacher_overrides: [],
      conflict_audit_log: [],
      student_contestations: [],
      active_students_count: 0,
      pending_contestations_count: 0,
      source: 'offline_local',
    };
  }
  return buildOfflineClassOverview();
}

export async function fetchLiveActivityResilient(
  scope: TeacherScope = 'simulation'
): Promise<LiveActivityData> {
  try {
    const res = await fetchWithTimeout(
      `${API_BASE}/api/teacher/live-activity?scope=${encodeURIComponent(scope)}`,
      { method: 'GET' },
      15000
    );
    if (res.ok) {
      const data = (await res.json()) as Omit<LiveActivityData, 'source'>;
      return { ...data, source: 'backend' };
    }
  } catch {
    // Mode hors-ligne local
  }
  return {
    active_students: [],
    recent_attempts: [],
    contestations: [],
    pending_contestations_count: 0,
    active_overrides_count: 0,
    source: 'offline_local',
  };
}

export async function resolveContestationResilient(
  contestationId: number,
  decision: 'ACCEPTED' | 'REJECTED',
  teacherReplyFr: string
): Promise<{ ok: boolean; offline: boolean }> {
  try {
    const res = await fetchWithTimeout(
      `${API_BASE}/api/teacher/contestations/${contestationId}/resolve`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision,
          teacher_reply_fr: teacherReplyFr,
        }),
      },
      15000
    );
    if (res.ok) return { ok: true, offline: false };
  } catch {
    // Hors-ligne
  }
  return { ok: false, offline: true };
}

export async function createTeacherStudentResilient(
  studentId: string,
  classe = '1ère D',
  zone: 'urbain' | 'rural' = 'urbain'
): Promise<{ ok: boolean; studentId?: string; offline: boolean }> {
  try {
    const res = await fetchWithTimeout(
      `${API_BASE}/api/teacher/students`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ student_id: studentId, classe, zone }),
      },
      15000
    );
    if (res.ok) {
      const data = (await res.json()) as { student?: { student_id: string } };
      return { ok: true, studentId: data.student?.student_id, offline: false };
    }
  } catch {
    // Hors-ligne
  }
  return { ok: false, offline: true };
}

export async function downloadTeacherWorksheetsPdf(
  scope: TeacherScope = 'simulation'
): Promise<boolean> {
  try {
    const res = await fetchWithTimeout(
      `${API_BASE}/api/teacher/worksheets/pdf?scope=${encodeURIComponent(scope)}`,
      { method: 'GET' },
      15000
    );
    if (res.ok && (res.headers.get('content-type') || '').includes('application/pdf')) {
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download =
        scope === 'real' ? 'sankofa_fiches_td_classe_reelle_1d.pdf' : 'sankofa_4_fiches_td_1d.pdf';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      return true;
    }
  } catch {
    // Repli impression navigateur
  }
  return false;
}

export async function submitTeacherOverrideResilient(
  entityId: string,
  action: 'VALIDATE' | 'EDIT' | 'INVALIDATE',
  contentFr: string,
  teacherNote: string
): Promise<{ ok: boolean; offline: boolean }> {
  await recordLocalEvent('CONTENT_OVERRIDE', entityId, {
    actor_role: 'TEACHER',
    action,
    content_fr: contentFr,
    teacher_note: teacherNote,
  });

  try {
    const res = await fetchWithTimeout(
      `${API_BASE}/api/teacher/overrides`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entity_id: entityId,
          action,
          content_fr: contentFr,
          teacher_note: teacherNote,
          lamport_ts: Math.floor(Date.now() / 1000) % 100000,
        }),
      },
      15000
    );
    if (res.ok) return { ok: true, offline: false };
  } catch {
    // Enregistré dans Dexie
  }
  return { ok: true, offline: true };
}

export async function toggleKillSwitchResilient(
  enabled: boolean,
  reason = 'Test Jury Panne IA'
): Promise<{ kill_switch_active: boolean; kaggle_enabled: boolean; mode: string; offline: boolean }> {
  try {
    const res = await fetchWithTimeout(
      `${API_BASE}/api/admin/kill-switch`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled, reason }),
      },
      15000
    );
    if (res.ok) {
      const data = (await res.json()) as {
        kill_switch_active: boolean;
        kaggle_enabled: boolean;
        mode: string;
      };
      return { ...data, offline: false };
    }
  } catch {
    // Repli local
  }
  return {
    kill_switch_active: enabled,
    kaggle_enabled: false,
    mode: enabled ? 'OFFLINE_FALLBACK' : 'PWA_AUTONOMOUS',
    offline: true,
  };
}

export interface ConflictSimulationResult {
  scenario: string;
  winner_role: 'TEACHER';
  ai_event: { actor_role: string; lamport_ts: number; content_fr: string };
  teacher_event: { actor_role: string; lamport_ts: number; content_fr: string };
  audit_reason: string;
  source: 'backend' | 'offline_local';
}

export async function simulateCrdtConflictResilient(): Promise<ConflictSimulationResult> {
  try {
    const res = await fetchWithTimeout(`${API_BASE}/api/admin/simulate-conflict`, { method: 'POST' }, 15000);
    if (res.ok) {
      const data = (await res.json()) as {
        scenario: string;
        winning_override?: { content_fr?: string };
      };
      return {
        scenario: data.scenario || 'CRDT_CONFLICT_AI_20_VS_TEACHER_15',
        winner_role: 'TEACHER',
        ai_event: {
          actor_role: 'AI_AUTO',
          lamport_ts: 20,
          content_fr: 'Suggestion IA automatique sur C(5,3).',
        },
        teacher_event: {
          actor_role: 'TEACHER',
          lamport_ts: 15,
          content_fr:
            data.winning_override?.content_fr ||
            'Explication validée par le professeur de Maths 1ère D (MENA/DPFC).',
        },
        audit_reason:
          'Règle de priorité CRDT appliquée côté backend : TEACHER (rang 3) > STUDENT (rang 2) > AI_AUTO (rang 1), même avec lamport_ts inférieur (15 < 20).',
        source: 'backend',
      };
    }
  } catch {
    // Démonstration locale déterministe
  }

  return {
    scenario: 'CRDT_CONFLICT_AI_20_VS_TEACHER_15',
    winner_role: 'TEACHER',
    ai_event: {
      actor_role: 'AI_AUTO',
      lamport_ts: 20,
      content_fr: 'Suggestion IA automatique sur C(5,3).',
    },
    teacher_event: {
      actor_role: 'TEACHER',
      lamport_ts: 15,
      content_fr: 'Explication validée par le professeur de Maths 1ère D (MENA/DPFC).',
    },
    audit_reason:
      'Règle de priorité CRDT déterministe (mode local) : TEACHER (rang 3) supplante AI_AUTO (rang 1) indépendamment de l’horloge de Lamport (15 vs 20).',
    source: 'offline_local',
  };
}

export async function syncPendingEventsResilient(): Promise<{
  pendingBefore: number;
  syncedCount: number;
  offline: boolean;
}> {
  let pending: Array<{
    event_id: string;
    device_id: string;
    lamport_ts: number;
    actor_role: string;
    entity_type: string;
    entity_id: string;
    payload: Record<string, unknown>;
  }> = [];
  try {
    pending = await sankofaDb.pendingEvents.where('synced').equals(0).toArray();
  } catch {
    return { pendingBefore: 0, syncedCount: 0, offline: true };
  }

  if (pending.length === 0) {
    return { pendingBefore: 0, syncedCount: 0, offline: false };
  }

  try {
    const res = await fetchWithTimeout(
      `${API_BASE}/api/sync/events`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ events: pending }),
      },
      15000
    );
    if (res.ok) {
      await Promise.all(
        pending.map((ev) => sankofaDb.pendingEvents.update(ev.event_id, { synced: 1 }))
      );
      return { pendingBefore: pending.length, syncedCount: pending.length, offline: false };
    }
  } catch {
    // Reste en attente dans IndexedDB
  }
  return { pendingBefore: pending.length, syncedCount: 0, offline: true };
}

export async function exportAllDataResilient(format: 'jsonld' | 'csv'): Promise<'backend' | 'offline_local'> {
  try {
    const res = await fetchWithTimeout(
      `${API_BASE}/api/admin/export?format=${format}`,
      { method: 'GET' },
      15000
    );
    if (res.ok) {
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = format === 'jsonld' ? 'sankofa_export_1d.jsonld' : 'sankofa_export_1d.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      return 'backend';
    }
  } catch {
    // Génération directe dans le navigateur (0 dépendance serveur)
  }

  const overview = buildOfflineClassOverview();
  let content = '';
  let mime = 'application/ld+json';
  let filename = 'sankofa_export_1d.jsonld';

  if (format === 'jsonld') {
    content = JSON.stringify(
      {
        '@context': {
          '@vocab': 'https://schema.org/',
          sankofa: 'https://sankofa-study.ci/ns#',
          is_synthetic: 'sankofa:isSynthetic',
        },
        '@type': 'Dataset',
        name: 'Sankofa Study 1ère D — Export Ouvert Souverain',
        is_synthetic: true,
        curriculum_chapters_count: localCurriculum.chapters.length,
        students: overview.students,
      },
      null,
      2
    );
  } else {
    mime = 'text/csv;charset=utf-8';
    filename = 'sankofa_export_1d.csv';
    const header = 'student_id,is_synthetic,zone,mean_mastery,dropout_risk,cluster_id,recommended_remediation_node';
    const rows = overview.students.map(
      (s) =>
        `${s.student_id},true,${s.zone},${s.mean_mastery},${s.dropout_risk},${s.cluster_id},${s.recommended_remediation_node}`
    );
    content = [header, ...rows].join('\n');
  }

  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return 'offline_local';
}

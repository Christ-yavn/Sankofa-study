import Dexie, { type Table } from 'dexie';
import type { MotionScene } from '../types/curriculum';

export interface StudentProgressRecord {
  nodeId: string;
  studentKey?: string;
  studentId?: string;
  videoCompleted: boolean;
  thermometerPassed: boolean;
  tdCompleted: boolean;
  protegeConsolidated?: boolean;
  lastUpdatedAt: number;
}

export interface CachedAnalogyRecord {
  cacheKey: string;
  nodeId: string;
  mode: string;
  title: string;
  explanationFr: string;
  scenes: MotionScene[];
  cachedAt: number;
}

export interface WordTiming {
  word: string;
  start_ms: number;
  end_ms: number;
}

export interface CachedAudioRecord {
  textHash: string;
  blob: Blob;
  durationMs?: number;
  wordTimings?: WordTiming[];
  voiceLabel?: string;
  cachedAt: number;
}

export interface PendingEventRecord {
  event_id: string;
  device_id: string;
  lamport_ts: number;
  actor_role: 'STUDENT' | 'TEACHER' | 'AI_AUTO';
  entity_type: string;
  entity_id: string;
  payload: Record<string, unknown>;
  synced: number;
  createdAt: number;
}

export interface StudentMemoRecord {
  id: string;
  studentId?: string;
  exerciseId: string;
  nodeId: string;
  exerciseTitle: string;
  trapAvoidedFr: string;
  studentExplanationFr: string;
  badge: string;
  createdAt: number;
}

/** Génère un identifiant ordonné dans le temps au format UUIDv7. */
export function generateUuidV7(): string {
  const now = Date.now();
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[0] = (now / 2 ** 40) & 0xff;
  bytes[1] = (now / 2 ** 32) & 0xff;
  bytes[2] = (now / 2 ** 24) & 0xff;
  bytes[3] = (now / 2 ** 16) & 0xff;
  bytes[4] = (now / 2 ** 8) & 0xff;
  bytes[5] = now & 0xff;
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

class SankofaDatabase extends Dexie {
  studentProgress!: Table<StudentProgressRecord, string>;
  cachedAnalogies!: Table<CachedAnalogyRecord, string>;
  cachedAudio!: Table<CachedAudioRecord, string>;
  pendingEvents!: Table<PendingEventRecord, string>;
  studentMemos!: Table<StudentMemoRecord, string>;

  constructor() {
    super('SankofaStudy1D');
    this.version(1).stores({
      studentProgress: 'nodeId, lastUpdatedAt',
      cachedAnalogies: 'cacheKey, nodeId, mode, cachedAt',
      cachedAudio: 'textHash, cachedAt',
      pendingEvents: 'event_id, synced, lamport_ts, createdAt',
    });
    this.version(2).stores({
      studentProgress: 'nodeId, lastUpdatedAt',
      cachedAnalogies: 'cacheKey, nodeId, mode, cachedAt',
      cachedAudio: 'textHash, cachedAt',
      pendingEvents: 'event_id, synced, lamport_ts, createdAt',
      studentMemos: 'id, exerciseId, nodeId, createdAt',
    });
    this.version(3).stores({
      studentProgress: 'studentKey, studentId, nodeId, lastUpdatedAt',
      cachedAnalogies: 'cacheKey, nodeId, mode, cachedAt',
      cachedAudio: 'textHash, cachedAt',
      pendingEvents: 'event_id, synced, lamport_ts, createdAt',
      studentMemos: 'id, studentId, exerciseId, nodeId, createdAt',
    });
  }
}

export const sankofaDb = new SankofaDatabase();

let localLamport = 1;

function resolveProgressKey(studentId: string, nodeId: string): string {
  return `${studentId}::${nodeId}`;
}

export async function recordLocalEvent(
  entityType: string,
  entityId: string,
  payload: Record<string, unknown>
): Promise<void> {
  localLamport += 1;
  try {
    await sankofaDb.pendingEvents.put({
      event_id: generateUuidV7(),
      device_id: 'sankofa-pwa-local',
      lamport_ts: localLamport,
      actor_role: 'STUDENT',
      entity_type: entityType,
      entity_id: entityId,
      payload,
      synced: 0,
      createdAt: Date.now(),
    });
  } catch {
    // IndexedDB indisponible en environnement de test sans stockage navigateur
  }
}

export async function markNodeProgress(
  nodeId: string,
  patch: Partial<Omit<StudentProgressRecord, 'nodeId' | 'studentKey' | 'studentId' | 'lastUpdatedAt'>>,
  studentId = 'STD_KOUADIO_CHRIST'
): Promise<void> {
  const key = resolveProgressKey(studentId, nodeId);
  try {
    const existing = (await sankofaDb.studentProgress.get(key)) ?? {
      studentKey: key,
      studentId,
      nodeId,
      videoCompleted: false,
      thermometerPassed: false,
      tdCompleted: false,
      protegeConsolidated: false,
      lastUpdatedAt: Date.now(),
    };
    await sankofaDb.studentProgress.put({
      ...existing,
      ...patch,
      studentKey: key,
      studentId,
      nodeId,
      lastUpdatedAt: Date.now(),
    });
  } catch {
    // Ignorer silencieusement si IndexedDB n'est pas disponible
  }
}

export async function loadAllProgress(
  studentId = 'STD_KOUADIO_CHRIST'
): Promise<Record<string, StudentProgressRecord>> {
  try {
    const rows = await sankofaDb.studentProgress
      .where('studentId')
      .equals(studentId)
      .toArray();
    const map: Record<string, StudentProgressRecord> = {};
    for (const r of rows) {
      map[r.nodeId] = r;
    }
    return map;
  } catch {
    return {};
  }
}

export async function saveStudentMemo(
  memo: Omit<StudentMemoRecord, 'id' | 'createdAt'>,
  studentId = 'STD_KOUADIO_CHRIST'
): Promise<StudentMemoRecord> {
  const sid = memo.studentId || studentId;
  const record: StudentMemoRecord = {
    ...memo,
    studentId: sid,
    id: `memo_${sid}_${memo.exerciseId}`,
    createdAt: Date.now(),
  };
  try {
    await sankofaDb.studentMemos.put(record);
  } catch {
    // Ignorer si IndexedDB indisponible
  }
  return record;
}

export async function loadStudentMemos(
  studentId = 'STD_KOUADIO_CHRIST'
): Promise<StudentMemoRecord[]> {
  try {
    const rows = await sankofaDb.studentMemos
      .where('studentId')
      .equals(studentId)
      .toArray();
    return rows.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

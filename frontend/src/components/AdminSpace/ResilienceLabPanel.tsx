import React, { useEffect, useState } from 'react';
import { CheckCircle2, Database, GitMerge, Power, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  simulateCrdtConflictResilient,
  syncPendingEventsResilient,
  toggleKillSwitchResilient,
  type ConflictSimulationResult,
} from '../../api/teacherAdminClient';
import { sankofaDb } from '../../db/sankofaDb';

export const ResilienceLabPanel: React.FC = () => {
  const [killSwitch, setKillSwitch] = useState<boolean>(false);
  const [killModeLabel, setKillModeLabel] = useState<string>('AUTO (Kaggle + Repli local)');
  const [conflictResult, setConflictResult] = useState<ConflictSimulationResult | null>(null);
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const refreshPendingCount = async () => {
    try {
      const count = await sankofaDb.pendingEvents.where('synced').equals(0).count();
      setPendingCount(count);
    } catch {
      setPendingCount(0);
    }
  };

  useEffect(() => {
    void refreshPendingCount();
  }, []);

  const handleToggleKillSwitch = async () => {
    const next = !killSwitch;
    const res = await toggleKillSwitchResilient(next, 'Démonstration Jury NAWEIL');
    setKillSwitch(res.kill_switch_active);
    setKillModeLabel(
      res.kill_switch_active
        ? 'OFFLINE_FALLBACK (Kaggle coupé — 100 % continuité locale)'
        : 'AUTO (Kaggle actif si joignable + Repli local)'
    );
  };

  const handleSimulateConflict = async () => {
    const res = await simulateCrdtConflictResilient();
    setConflictResult(res);
  };

  const handleSyncCrdt = async () => {
    const res = await syncPendingEventsResilient();
    await refreshPendingCount();
    if (res.pendingBefore === 0) {
      setSyncMessage('Aucun événement en attente dans IndexedDB : tout est déjà synchronisé.');
    } else if (res.offline) {
      setSyncMessage(
        `${res.pendingBefore} événement(s) conservé(s) en sécurité dans IndexedDB (serveur hors-ligne).`
      );
    } else {
      setSyncMessage(`${res.syncedCount} événement(s) synchronisé(s) via CRDT avec le serveur.`);
    }
  };

  return (
    <div className="space-y-5">
      {/* Scénario 4 : Kill-Switch Panne IA Kaggle */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-xl">
            <span className="rounded-full bg-[#111827] px-2.5 py-0.5 text-[10px] font-extrabold text-[#FFD700]">
              Scénario 4 — Panne IA &amp; Mode Hors-Ligne
            </span>
            <h2 className="mt-2 text-base font-extrabold text-[#111827]">
              Interrupteur Kill-Switch IA Kaggle
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#374151]">
              Coupe volontairement le serveur GPU Kaggle pour prouver que les 6 vidéos codées, le
              vérificateur exact et le tuteur socratique continuent à répondre sans aucune erreur.
            </p>
            <p className="mt-2 font-mono text-xs font-bold text-[#111827]">
              État actuel : {killModeLabel}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleToggleKillSwitch()}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-3 text-xs font-black shadow-sm transition ${
              killSwitch
                ? 'bg-[#EA580C] text-white hover:bg-[#DC2626]'
                : 'bg-[#FFD700] text-[#111827] hover:bg-[#FACC15]'
            }`}
          >
            <Power className="h-4 w-4" />
            <span>{killSwitch ? 'Réactiver Kaggle' : 'Couper Kaggle (Kill-Switch)'}</span>
          </button>
        </div>
      </section>

      {/* Scénario 6 : Simulateur de Conflit CRDT */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="rounded-full bg-[#111827] px-2.5 py-0.5 text-[10px] font-extrabold text-[#FFD700]">
              Scénario 6 — Conflit CRDT Multi-Acteurs
            </span>
            <h2 className="mt-2 text-base font-extrabold text-[#111827]">
              Simulateur de Conflit : AI_AUTO (lamport=20) vs TEACHER (lamport=15)
            </h2>
            <p className="mt-1 text-xs text-[#374151]">
              Démontre la hiérarchie stricte <strong>TEACHER &gt; STUDENT &gt; AI_AUTO</strong>{' '}
              même lorsque l&apos;horloge logique de l&apos;IA est supérieure.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleSimulateConflict()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#111827] px-4 py-2.5 text-xs font-extrabold text-[#FFD700] hover:bg-black"
          >
            <GitMerge className="h-4 w-4" />
            <span>Simuler un conflit CRDT</span>
          </button>
        </div>

        {conflictResult && (
          <div className="mt-4 space-y-3 rounded-xl border border-[#16A34A]/40 bg-[#16A34A]/5 p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-extrabold text-[#16A34A]">
                <ShieldCheck className="h-4 w-4" />
                Gagnant déterministe : {conflictResult.winner_role}
              </span>
              <span className="font-mono text-[11px] text-gray-500">
                {conflictResult.scenario}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-[#E5E7EB] bg-white p-3 opacity-75">
                <p className="font-mono text-[11px] font-bold text-gray-500">
                  REJETÉ · {conflictResult.ai_event.actor_role} (lamport=
                  {conflictResult.ai_event.lamport_ts})
                </p>
                <p className="mt-1 text-[#374151]">{conflictResult.ai_event.content_fr}</p>
              </div>
              <div className="rounded-lg border-2 border-[#16A34A] bg-white p-3">
                <p className="font-mono text-[11px] font-extrabold text-[#16A34A]">
                  CONSERVÉ · {conflictResult.teacher_event.actor_role} (lamport=
                  {conflictResult.teacher_event.lamport_ts})
                </p>
                <p className="mt-1 font-semibold text-[#111827]">
                  {conflictResult.teacher_event.content_fr}
                </p>
              </div>
            </div>

            <p className="text-[11px] text-[#374151]">{conflictResult.audit_reason}</p>
          </div>
        )}
      </section>

      {/* File locale IndexedDB & Synchronisation CRDT */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F3F4F6] text-[#111827]">
              <Database className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#111827]">
                File locale IndexedDB (Dexie.js)
              </h3>
              <p className="text-xs text-gray-500">
                Événements en attente de synchronisation :{' '}
                <strong className="text-[#111827]">{pendingCount}</strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleSyncCrdt()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#FFD700] px-4 py-2.5 text-xs font-extrabold text-[#111827] shadow-xs hover:bg-[#FACC15]"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Synchroniser (CRDT)</span>
          </button>
        </div>

        {syncMessage && (
          <div className="mt-3 inline-flex items-center gap-2 rounded-xl bg-[#F9FAFB] px-3 py-2 text-xs font-semibold text-[#111827]">
            <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
            <span>{syncMessage}</span>
          </div>
        )}
      </section>
    </div>
  );
};

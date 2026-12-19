import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BarChart3, Layers, ShieldAlert, ShieldCheck } from 'lucide-react';
import {
  buildOfflineClassOverview,
  fetchClassOverviewResilient,
  fetchLiveActivityResilient,
  getTeacherScope,
  type ClassOverviewData,
  type LiveActivityData,
} from '../../api/teacherAdminClient';
import type { AuthUser, CurriculumData } from '../../types/curriculum';
import { ClassOverviewPanel } from './ClassOverviewPanel';
import { ClusterGroupsPanel } from './ClusterGroupsPanel';
import { LiveStudentActivityPanel } from './LiveStudentActivityPanel';
import { TeacherSupervisionPanel } from './TeacherSupervisionPanel';

interface TeacherSpaceProps {
  curriculum: CurriculumData;
  currentUser?: AuthUser | null;
  onBackToCourses: () => void;
  onCurriculumUpdated?: () => void;
  hideBackToCourses?: boolean;
}

type TeacherSubTab = 'overview' | 'clusters' | 'supervision';

const EMPTY_LIVE: LiveActivityData = {
  active_students: [],
  recent_attempts: [],
  contestations: [],
  pending_contestations_count: 0,
  active_overrides_count: 0,
  source: 'offline_local',
};

export const TeacherSpace: React.FC<TeacherSpaceProps> = ({
  curriculum,
  currentUser = null,
  onBackToCourses,
  onCurriculumUpdated,
  hideBackToCourses = false,
}) => {
  const teacherScope = useMemo(() => getTeacherScope(currentUser), [currentUser]);
  const isRealClass = teacherScope === 'real';
  const [subTab, setSubTab] = useState<TeacherSubTab>('overview');
  const [overview, setOverview] = useState<ClassOverviewData>(() => buildOfflineClassOverview());
  const [liveData, setLiveData] = useState<LiveActivityData>(EMPTY_LIVE);
  const [loadingLive, setLoadingLive] = useState<boolean>(false);

  const refreshAll = useCallback(async () => {
    setLoadingLive(true);
    const [ov, live] = await Promise.all([
      fetchClassOverviewResilient(teacherScope),
      fetchLiveActivityResilient(teacherScope),
    ]);
    setOverview(ov);
    setLiveData(live);
    setLoadingLive(false);
  }, [teacherScope]);

  useEffect(() => {
    void refreshAll();
    if (!isRealClass) return;
    const interval = window.setInterval(() => {
      void refreshAll();
    }, 10000);
    return () => window.clearInterval(interval);
  }, [refreshAll, isRealClass]);

  const nodeLabels = useMemo(() => {
    const map: Record<string, string> = {};
    for (const n of curriculum.causal_graph.nodes) {
      map[n.id] = n.short_label;
    }
    return map;
  }, [curriculum.causal_graph.nodes]);

  const isBackendConnected = overview.source === 'backend' || liveData.source === 'backend';

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      {/* Bandeau de transparence NAWEIL + Voyant de connexion honnête */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[#FFD700] bg-[#FFD700]/20 px-4 py-3 text-xs font-extrabold text-[#111827]">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0 text-[#111827]" />
          <span>
            {isRealClass
              ? `CLASSE RÉELLE 1ÈRE D — ${currentUser?.display_name || 'MR KASSI FRANC'} · Synchronisé en temps réel avec ${overview.student_count} compte(s) élève(s) créé(s)`
              : 'DONNÉES SYNTHÉTIQUES (Prof Test) — Classe simulée de 80 élèves (Première D · Zéro donnée personnelle réelle)'}
          </span>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold ${
            isBackendConnected
              ? 'bg-[#16A34A] text-white'
              : 'bg-amber-500 text-[#111827]'
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              isBackendConnected ? 'bg-white' : 'bg-[#111827]'
            }`}
          />
          {isBackendConnected
            ? 'Backend SQLite Connecté (Temps réel)'
            : 'Mode Hors-Ligne Local (Démarrez le backend pour la synchro SQLite)'}
        </span>
      </div>

      {/* En-tête & navigation interne Professeur */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-[#111827]">
            Espace Professeur — Mathématiques 1ère D
          </h1>
          <p className="text-xs text-gray-500">
            Suivi temps réel SQLite, différenciation en 4 îlots papier et contrôle des contenus IA
          </p>
        </div>

        {!hideBackToCourses && (
          <button
            type="button"
            onClick={onBackToCourses}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-bold text-[#111827] hover:bg-[#F9FAFB]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Retour aux cours
          </button>
        )}
      </div>

      {/* Panneau prioritaire temps réel : Élève actif + Essais + Contestations */}
      <LiveStudentActivityPanel
        liveData={liveData}
        loading={loadingLive}
        nodeLabels={nodeLabels}
        onRefresh={() => void refreshAll()}
      />

      {/* Sous-onglets */}
      <div className="flex flex-wrap gap-2 border-b border-[#E5E7EB] pb-3">
        {(
          [
            ['overview', `Vue d’ensemble & Heatmap (${overview.student_count})`, BarChart3],
            ['clusters', `${overview.clusters.length || 4} Îlots K-Means & Fiches PDF`, Layers],
            ['supervision', 'Supervision Contenus IA', ShieldCheck],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              subTab === id
                ? 'bg-[#111827] text-[#FFD700] shadow-xs'
                : 'border border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F9FAFB]'
            }`}
          >
            <Icon className="h-4 w-4" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {subTab === 'overview' && (
        <ClassOverviewPanel overview={overview} nodeLabels={nodeLabels} />
      )}
      {subTab === 'clusters' && (
        <ClusterGroupsPanel clusters={overview.clusters} nodeLabels={nodeLabels} scope={teacherScope} />
      )}
      {subTab === 'supervision' && (
        <TeacherSupervisionPanel
          curriculum={curriculum}
          onCurriculumUpdated={() => {
            onCurriculumUpdated?.();
            void refreshAll();
          }}
        />
      )}
    </div>
  );
};

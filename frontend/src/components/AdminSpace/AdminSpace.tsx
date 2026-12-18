import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Brain,
  FlaskConical,
  LockOpen,
  ShieldAlert,
  WifiOff,
} from 'lucide-react';
import { fetchClassOverviewResilient } from '../../api/teacherAdminClient';
import type { CurriculumData } from '../../types/curriculum';
import { CausalBktInspector } from './CausalBktInspector';
import { ResilienceLabPanel } from './ResilienceLabPanel';
import { ScienceEconomyPanel } from './ScienceEconomyPanel';
import { SovereigntyExportPanel } from './SovereigntyExportPanel';

interface AdminSpaceProps {
  curriculum: CurriculumData;
  onBackToCourses: () => void;
}

type AdminSubTab = 'cognitive' | 'resilience' | 'sovereignty' | 'science';

export const AdminSpace: React.FC<AdminSpaceProps> = ({
  curriculum,
  onBackToCourses,
}) => {
  const [subTab, setSubTab] = useState<AdminSubTab>('cognitive');
  const [contestations, setContestations] = useState<Array<Record<string, unknown>>>([]);

  useEffect(() => {
    let active = true;
    fetchClassOverviewResilient().then((ov) => {
      if (active) setContestations(ov.student_contestations ?? []);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#111827] px-3 py-1 text-[11px] font-extrabold text-[#FFD700]">
            <ShieldAlert className="h-3.5 w-3.5" />
            Administration &amp; Labo Jury NAWEIL (Séparé de l&apos;écran élève)
          </span>
          <h1 className="mt-2 text-2xl font-black tracking-tight text-[#111827]">
            Supervision Technique, Résilience &amp; Preuves Scientifiques
          </h1>
        </div>

        <button
          type="button"
          onClick={onBackToCourses}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-bold text-[#111827] hover:bg-[#F9FAFB]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Retour aux cours
        </button>
      </div>

      {/* 4 sous-onglets couvrant les 7 scénarios critiques */}
      <div className="flex flex-wrap gap-2 border-b border-[#E5E7EB] pb-3">
        {(
          [
            ['cognitive', '1. Causal-BKT & Explicabilité', Brain],
            ['resilience', '2. Panne IA & Conflits CRDT', WifiOff],
            ['sovereignty', '3. Souveraineté & Export', LockOpen],
            ['science', '4. Science, Équité & Crise -80 %', FlaskConical],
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

      {subTab === 'cognitive' && (
        <CausalBktInspector curriculum={curriculum} contestations={contestations} />
      )}
      {subTab === 'resilience' && <ResilienceLabPanel />}
      {subTab === 'sovereignty' && <SovereigntyExportPanel />}
      {subTab === 'science' && <ScienceEconomyPanel />}
    </div>
  );
};

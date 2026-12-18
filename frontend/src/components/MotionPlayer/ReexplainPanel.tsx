import React from 'react';
import { Lightbulb, Loader2 } from 'lucide-react';
import type { ExplanationWay } from '../../types/curriculum';

interface ReexplainPanelProps {
  activeWay: ExplanationWay;
  loadingWay: boolean;
  activeSummary: string | null;
  onSelectWay: (way: ExplanationWay) => void;
}

const WAY_OPTIONS: Array<{ id: ExplanationWay; label: string; subtitle: string }> = [
  {
    id: 'way_1_official',
    label: 'Façon 1 : Cours officiel',
    subtitle: 'Exemple du programme 1ère D',
  },
  {
    id: 'way_2_analogy',
    label: 'Façon 2 : Autre exemple concret',
    subtitle: 'Image de la vie quotidienne',
  },
  {
    id: 'way_3_small_numbers',
    label: 'Façon 3 : Petits nombres (visuel)',
    subtitle: 'Tous les cas listés avec n=3, p=2',
  },
];

export const ReexplainPanel: React.FC<ReexplainPanelProps> = ({
  activeWay,
  loadingWay,
  activeSummary,
  onSelectWay,
}) => {
  return (
    <section className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FFD700] text-[#111827]">
            <Lightbulb className="h-4 w-4" />
          </div>
          <h3 className="text-sm font-bold text-[#111827]">Explique-moi autrement</h3>
        </div>
        {loadingWay && <Loader2 className="h-4 w-4 animate-spin text-[#111827]" />}
      </div>

      <div className="flex flex-col gap-2">
        {WAY_OPTIONS.map((opt) => {
          const isActive = activeWay === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onSelectWay(opt.id)}
              className={`w-full rounded-xl border px-3.5 py-2.5 text-left transition ${
                isActive
                  ? 'border-[#111827] bg-[#FFD700] text-[#111827] shadow-sm'
                  : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#111827] hover:border-gray-300 hover:bg-gray-100'
              }`}
            >
              <div className="text-xs font-extrabold">{opt.label}</div>
              <div className={`text-[11px] ${isActive ? 'text-[#111827]/80' : 'text-gray-500'}`}>
                {opt.subtitle}
              </div>
            </button>
          );
        })}
      </div>

      {activeSummary && activeWay !== 'way_1_official' && (
        <div className="mt-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3 text-xs leading-relaxed text-[#374151]">
          {activeSummary}
        </div>
      )}
    </section>
  );
};

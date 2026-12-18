import React, { useState } from 'react';
import { easeOutBack, easeOutCubic, phase } from './motionUtils';

interface ChoiceTreeProps {
  propsData: Record<string, unknown>;
  sliderValues: Record<string, number>;
  progress: number;
  isPlaying?: boolean;
}

export const ChoiceTreeScene: React.FC<ChoiceTreeProps> = ({
  propsData,
  sliderValues,
  progress,
  isPlaying = false,
}) => {
  const [manualLeaf, setManualLeaf] = useState<number | null>(null);

  const isTable4 = Array.isArray(propsData.table_4_tirages);
  const n = Math.min(4, Math.max(2, sliderValues.n ?? 3));
  const p = Math.min(3, Math.max(2, sliderValues.p ?? 2));

  if (isTable4) {
    const rows = propsData.table_4_tirages as Array<{
      ordre: boolean;
      repetition: boolean;
      outil: string;
    }>;
    const activeCardIdx = Math.min(rows.length - 1, Math.floor(progress * rows.length));

    return (
      <div className="flex h-full w-full flex-col justify-between p-4 pb-12 sm:p-5 sm:pb-14">
        <span className="w-fit rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[#FFD700]">
          Boussole de décision — 4 situations de dénombrement
        </span>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {rows.map((row, idx) => {
            const cardT = easeOutBack(phase(progress, idx * 0.2, idx * 0.2 + 0.22));
            const isCurrent = isPlaying && idx === activeCardIdx;
            return (
              <div
                key={row.outil}
                style={{
                  opacity: 0.25 + cardT * 0.75,
                  transform: `translateY(${(1 - cardT) * 14}px) scale(${isCurrent ? 1.03 : 0.96 + cardT * 0.04})`,
                }}
                className={`rounded-xl border p-3 transition-colors ${
                  isCurrent
                    ? 'border-[#FFD700] bg-[#FFD700]/15 shadow-[0_0_20px_rgba(255,215,0,0.22)]'
                    : cardT > 0.5
                    ? 'border-[#FFD700]/50 bg-white/10'
                    : 'border-white/10 bg-white/5'
                }`}
              >
                <div className="mb-1 flex gap-2 text-[11px] font-semibold">
                  <span className="rounded bg-white/10 px-2 py-0.5 text-gray-200">
                    Ordre : {row.ordre ? 'Oui' : 'Non'}
                  </span>
                  <span className="rounded bg-white/10 px-2 py-0.5 text-gray-200">
                    Répétition : {row.repetition ? 'Oui' : 'Non'}
                  </span>
                </div>
                <div className="text-sm font-extrabold text-[#FFD700]">{row.outil}</div>
              </div>
            );
          })}
        </div>
        <div className="text-center text-xs text-gray-300">
          Pose toujours ces 2 questions avant de choisir la formule.
        </div>
      </div>
    );
  }

  const level1Labels = ['Jaune', 'Blanc', 'Noir', 'Or'].slice(0, n);
  const level2Labels = ['Noir', 'Blanc', 'Gris'].slice(0, p);
  const totalLeaves = n * p;

  // Parcours cinétique des branches au fil de la narration (chaque chemin s'illumine à tour de rôle)
  const autoLeaf = Math.min(totalLeaves - 1, Math.floor(progress * totalLeaves));
  const activeLeaf = manualLeaf !== null ? manualLeaf % totalLeaves : autoLeaf;
  const activeI = Math.floor(activeLeaf / p);
  const activeJ = activeLeaf % p;

  // Particule lumineuse voyageant de la racine Ω -> Niveau 1 -> Feuille active
  const localStepT = (progress * totalLeaves) % 1;
  const activeY1 = ((activeI + 0.5) / n) * 190 + 10;
  const activeY2 = ((activeLeaf + 0.5) / totalLeaves) * 196 + 7;
  const pulseX =
    localStepT < 0.5
      ? 44 + (localStepT * 2) * (165 - 44)
      : 231 + ((localStepT - 0.5) * 2) * (316 - 231);
  const pulseY =
    localStepT < 0.5
      ? 105 + (localStepT * 2) * (activeY1 - 105)
      : activeY1 + ((localStepT - 0.5) * 2) * (activeY2 - activeY1);

  const revealedCount = Math.min(totalLeaves, Math.max(1, Math.ceil(progress * totalLeaves)));

  return (
    <div className="flex h-full w-full flex-col justify-between p-4 pb-12 sm:p-5 sm:pb-14">
      <div className="flex items-center justify-between">
        <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[#FFD700]">
          Arbre de choix interactif
        </span>
        <span className="font-mono text-xs font-bold text-white">
          Card(A × B) = {n} × {p} ={' '}
          <span className="rounded bg-[#FFD700]/20 px-1.5 py-0.5 text-[#FFD700]">
            {revealedCount}/{totalLeaves}
          </span>
        </span>
      </div>

      <div className="flex flex-1 items-center justify-center">
        <svg viewBox="0 0 430 212" className="h-full max-h-[225px] w-full">
          <defs>
            <filter id="treeGlow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Racine Ω pulsante */}
          <circle cx="34" cy="105" r={11 + (isPlaying ? Math.sin(progress * Math.PI * 14) * 1.5 : 0)} fill="#FFD700" filter="url(#treeGlow)" />
          <text x="34" y="109" textAnchor="middle" fill="#111827" fontSize="11" fontWeight="900">
            Ω
          </text>

          {level1Labels.map((l1, i) => {
            const y1 = ((i + 0.5) / n) * 190 + 10;
            const branch1T = easeOutCubic(phase(progress, i * 0.12, i * 0.12 + 0.22));
            const isBranch1Active = i === activeI;
            const pathD1 = `M 44 105 C 102 105, 108 ${y1}, 165 ${y1}`;

            return (
              <g key={l1}>
                <path
                  d={pathD1}
                  fill="none"
                  stroke={isBranch1Active ? '#FFD700' : '#64748B'}
                  strokeWidth={isBranch1Active ? '3' : '1.75'}
                  strokeDasharray="180"
                  strokeDashoffset={180 * (1 - branch1T)}
                  filter={isBranch1Active ? 'url(#treeGlow)' : undefined}
                />
                <g opacity={0.25 + branch1T * 0.75}>
                  <rect
                    x="165"
                    y={y1 - 12}
                    width="66"
                    height="24"
                    rx="8"
                    fill={isBranch1Active ? '#FFD700' : '#1E293B'}
                    stroke="#FFD700"
                    strokeWidth={isBranch1Active ? '2' : '1.2'}
                  />
                  <text
                    x="198"
                    y={y1 + 4}
                    textAnchor="middle"
                    fill={isBranch1Active ? '#111827' : '#FFFFFF'}
                    fontSize="11"
                    fontWeight="700"
                  >
                    {l1}
                  </text>
                </g>

                {level2Labels.map((l2, j) => {
                  const leafIdx = i * p + j;
                  const y2 = ((leafIdx + 0.5) / totalLeaves) * 196 + 7;
                  const leafT = easeOutCubic(
                    phase(progress, (leafIdx / totalLeaves) * 0.78, (leafIdx / totalLeaves) * 0.78 + 0.18)
                  );
                  const isSelected = leafIdx === activeLeaf;
                  const pathD2 = `M 231 ${y1} C 272 ${y1}, 276 ${y2}, 316 ${y2}`;

                  return (
                    <g
                      key={`${l1}-${l2}`}
                      onClick={() => setManualLeaf(leafIdx)}
                      className="cursor-pointer"
                    >
                      <path
                        d={pathD2}
                        fill="none"
                        stroke={isSelected ? '#FFD700' : '#475569'}
                        strokeWidth={isSelected ? '2.8' : '1.4'}
                        strokeDasharray="120"
                        strokeDashoffset={120 * (1 - leafT)}
                        filter={isSelected ? 'url(#treeGlow)' : undefined}
                      />
                      <g opacity={0.18 + leafT * 0.82}>
                        <rect
                          x="316"
                          y={y2 - 9.5}
                          width="98"
                          height="19"
                          rx="6"
                          fill={isSelected ? '#FFD700' : '#1E293B'}
                          stroke={isSelected ? '#FEF08A' : '#334155'}
                          strokeWidth="1.2"
                        />
                        <text
                          x="365"
                          y={y2 + 3.5}
                          textAnchor="middle"
                          fill={isSelected ? '#111827' : '#E2E8F0'}
                          fontSize="10"
                          fontWeight="800"
                        >
                          ({l1}, {l2})
                        </text>
                      </g>
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* Étincelle lumineuse qui parcourt la branche active en direct */}
          {isPlaying && (
            <circle
              cx={pulseX}
              cy={pulseY}
              r="4.5"
              fill="#FEF08A"
              stroke="#FFD700"
              strokeWidth="2"
              filter="url(#treeGlow)"
            />
          )}
        </svg>
      </div>

      <div className="text-center text-xs text-gray-300">
        Chemin actif :{' '}
        <strong className="text-[#FFD700]">
          ({level1Labels[activeI]}, {level2Labels[activeJ]})
        </strong>{' '}
        — total : <strong className="text-white">{totalLeaves} issues</strong>.
      </div>
    </div>
  );
};

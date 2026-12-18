import React from 'react';
import { easeOutBack, easeOutCubic, phase } from './motionUtils';

interface OrderSlotsProps {
  propsData: Record<string, unknown>;
  sliderValues: Record<string, number>;
  progress: number;
  isPlaying?: boolean;
}

export const OrderSlotsScene: React.FC<OrderSlotsProps> = ({
  propsData,
  sliderValues,
  progress,
  isPlaying = false,
}) => {
  const scenario = String(propsData.scenario ?? 'Cases ordonnées');
  const repetition = Boolean(propsData.repetition);
  const n = Math.max(2, Math.min(10, sliderValues.n ?? Number(propsData.n ?? 5)));
  const rawP = sliderValues.p ?? Number(propsData.p ?? 3);
  const p = repetition ? Math.max(1, Math.min(6, rawP)) : Math.max(1, Math.min(n, rawP));

  const slotChoices = Array.from({ length: p }, (_, idx) => (repetition ? n : Math.max(1, n - idx)));
  const total = slotChoices.reduce((acc, v) => acc * v, 1);

  const isKendal = scenario.toLowerCase().includes('kendal');
  const sampleChars = isKendal ? ['K', 'E', 'N', 'D', 'A', 'L'] : null;

  // Compteur total qui s'incrémente de façon fluide à mesure que les cases s'allument
  const totalT = easeOutCubic(phase(progress, 0.15, 0.88));
  const animatedTotal = Math.max(1, Math.round(total * totalT));
  const activeSlotIdx = Math.min(p - 1, Math.floor(progress * p));

  return (
    <div className="flex h-full w-full flex-col justify-between p-4 pb-12 sm:p-5 sm:pb-14">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[#FFD700]">
          {scenario}
        </span>
        <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-xs text-gray-200">
          {repetition
            ? 'Ordre + Répétition (n^p)'
            : p === n
            ? 'Permutation (n!)'
            : 'Ordre sans répétition (A_n^p)'}
        </span>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-4">
        <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
          {slotChoices.map((choices, idx) => {
            const slotStart = (idx / p) * 0.72;
            const slotT = easeOutBack(phase(progress, slotStart, slotStart + 0.22));
            const isCurrent = isPlaying && idx === activeSlotIdx;
            const displayVal = Math.max(1, Math.round(choices * Math.min(1, slotT)));

            return (
              <React.Fragment key={idx}>
                <div
                  style={{
                    opacity: 0.25 + Math.min(1, slotT) * 0.75,
                    transform: `translateY(${(1 - Math.min(1, slotT)) * 18}px) scale(${
                      isCurrent ? 1.08 : 0.88 + Math.min(1, slotT) * 0.12
                    })`,
                  }}
                  className={`relative flex h-20 w-16 flex-col items-center justify-center rounded-xl border-2 sm:h-24 sm:w-20 ${
                    isCurrent
                      ? 'border-[#FFD700] bg-[#FFD700]/25 shadow-[0_0_24px_rgba(255,215,0,0.35)]'
                      : slotT > 0.4
                      ? 'border-[#FFD700]/75 bg-[#FFD700]/12'
                      : 'border-white/15 bg-white/5'
                  }`}
                >
                  <span className="text-[10px] font-bold uppercase tracking-wider text-gray-300">
                    {sampleChars ? sampleChars[idx] : `Place ${idx + 1}`}
                  </span>
                  <span className="mt-0.5 text-2xl font-black text-[#FFD700] sm:text-3xl">
                    {displayVal}
                  </span>
                  <span className="text-[10px] text-gray-300">choix</span>
                </div>
                {idx < slotChoices.length - 1 && (
                  <span
                    className="text-lg font-black transition-colors"
                    style={{
                      color: slotT > 0.6 ? '#FFD700' : '#64748B',
                      transform: `scale(${slotT > 0.6 ? 1.15 : 0.9})`,
                    }}
                  >
                    ×
                  </span>
                )}
              </React.Fragment>
            );
          })}
        </div>

        <div className="rounded-xl border border-[#FFD700]/40 bg-white/10 px-4 py-2 font-mono text-sm text-white shadow-inner sm:text-base">
          {slotChoices.join(' × ')} ={' '}
          <strong className="text-lg text-[#FFD700]">
            {(progress >= 0.88 ? total : animatedTotal).toLocaleString('fr-FR')}
          </strong>
        </div>
      </div>

      <div className="text-center text-xs text-gray-300">
        {repetition
          ? `Chaque case conserve ${n} choix possibles car un élément peut se répéter.`
          : `À chaque case occupée, le nombre de choix diminue de 1 (${n}, ${Math.max(1, n - 1)}…).`}
      </div>
    </div>
  );
};

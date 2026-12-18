import React, { useState } from 'react';
import { RotateCw } from 'lucide-react';
import { easeOutBack, easeOutCubic, phase } from './motionUtils';

interface LifeAnalogyProps {
  propsData: Record<string, unknown>;
  sliderValues: Record<string, number>;
  progress: number;
  isPlaying?: boolean;
}

export const LifeAnalogyScene: React.FC<LifeAnalogyProps> = ({
  propsData,
  sliderValues,
  progress,
  isPlaying = false,
}) => {
  const [manualSpinOffset, setManualSpinOffset] = useState<number>(0);
  const scenario = String(propsData.scenario ?? propsData.context ?? propsData.rule ?? 'Situation concrète 1ère D');
  const sectors = Number(propsData.sectors ?? 0);
  const checklist = Array.isArray(propsData.checklist) ? (propsData.checklist as string[]) : null;
  const isWheel = sectors > 0 || scenario.toLowerCase().includes('roue');
  const nSectors = isWheel ? Math.max(4, Math.min(12, sliderValues.n ?? (sectors || 8))) : 8;

  if (isWheel) {
    const stepDeg = 360 / nSectors;
    // Rotation cinétique fluide pilotée par progress pendant la narration + relance manuelle possible
    const autoSpinDeg = easeOutCubic(progress) * 540 + 22;
    const totalAngle = autoSpinDeg + manualSpinOffset;

    return (
      <div className="flex h-full w-full flex-col justify-between p-4 pb-12 sm:p-5 sm:pb-14">
        <div className="flex items-center justify-between">
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[#FFD700]">
            {scenario}
          </span>
          <button
            type="button"
            onClick={() => setManualSpinOffset((a) => a + 220 + Math.floor(Math.random() * 180))}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFD700] px-3 py-1 text-xs font-bold text-[#111827] shadow-sm transition hover:bg-[#FACC15] active:scale-95"
          >
            <RotateCw className="h-3.5 w-3.5" />
            Tourner la roue
          </button>
        </div>

        <div className="flex flex-1 items-center justify-center gap-6">
          <div className="relative flex items-center justify-center">
            <div className="absolute -top-2 z-10 h-0 w-0 border-x-[9px] border-t-[15px] border-x-transparent border-t-[#FFD700] drop-shadow" />
            <svg
              viewBox="0 0 200 200"
              className="h-44 w-44"
              style={{
                transform: `rotate(${totalAngle}deg)`,
                transition: isPlaying ? 'none' : 'transform 0.7s cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              {Array.from({ length: nSectors }, (_, idx) => {
                const startRad = ((idx * stepDeg - 90) * Math.PI) / 180;
                const endRad = (((idx + 1) * stepDeg - 90) * Math.PI) / 180;
                const x1 = 100 + 88 * Math.cos(startRad);
                const y1 = 100 + 88 * Math.sin(startRad);
                const x2 = 100 + 88 * Math.cos(endRad);
                const y2 = 100 + 88 * Math.sin(endRad);
                const midRad = (startRad + endRad) / 2;
                const tx = 100 + 58 * Math.cos(midRad);
                const ty = 100 + 58 * Math.sin(midRad);
                const isEven = (idx + 1) % 2 === 0;
                return (
                  <g key={idx}>
                    <path
                      d={`M100,100 L${x1},${y1} A88,88 0 0,1 ${x2},${y2} Z`}
                      fill={isEven ? '#FFD700' : '#1E293B'}
                      stroke="#0F172A"
                      strokeWidth="2"
                    />
                    <text
                      x={tx}
                      y={ty + 4}
                      textAnchor="middle"
                      fill={isEven ? '#111827' : '#FFFFFF'}
                      fontSize="13"
                      fontWeight="900"
                    >
                      {idx + 1}
                    </text>
                  </g>
                );
              })}
              <circle cx="100" cy="100" r="14" fill="#0F172A" stroke="#FFD700" strokeWidth="3" />
            </svg>
          </div>

          <div className="hidden max-w-[190px] flex-col gap-2 text-xs text-gray-200 sm:flex">
            <div
              className="rounded-xl border border-white/15 bg-white/10 p-2.5"
              style={{ opacity: 0.4 + easeOutCubic(phase(progress, 0.1, 0.35)) * 0.6 }}
            >
              Chaque secteur a la probabilité{' '}
              <strong className="text-[#FFD700]">1/{nSectors}</strong>.
            </div>
            <div
              className="rounded-xl border border-[#FFD700]/40 bg-[#FFD700]/10 p-2.5"
              style={{ opacity: 0.4 + easeOutCubic(phase(progress, 0.45, 0.75)) * 0.6 }}
            >
              Somme totale : <strong className="text-[#FFD700]">{nSectors}/{nSectors} = 1</strong>.
            </div>
          </div>
        </div>
      </div>
    );
  }

  const titleT = easeOutBack(phase(progress, 0.0, 0.22));
  const cardAT = easeOutBack(phase(progress, 0.14, 0.36));
  const cardBT = easeOutBack(phase(progress, 0.32, 0.54));
  const cardCT = easeOutBack(phase(progress, 0.50, 0.72));
  const floatWave = isPlaying ? Math.sin(progress * Math.PI * 8) * 3 : 0;

  return (
    <div className="flex h-full w-full flex-col justify-between p-4 pb-12 sm:p-6 sm:pb-14">
      <span className="w-fit rounded-full bg-[#FFD700]/20 px-3 py-1 text-xs font-bold text-[#FFD700]">
        Mise en situation concrète
      </span>

      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <div
          style={{
            opacity: 0.35 + Math.min(1, titleT) * 0.65,
            transform: `translateY(${(1 - Math.min(1, titleT)) * 12}px)`,
          }}
          className="text-lg font-extrabold text-white sm:text-xl"
        >
          {scenario}
        </div>

        {checklist ? (
          <div className="grid w-full max-w-lg grid-cols-1 gap-2 text-left sm:grid-cols-2">
            {checklist.map((item, idx) => {
              const itemT = easeOutCubic(
                phase(progress, 0.12 + idx * 0.16, 0.28 + idx * 0.16)
              );
              return (
                <div
                  key={item}
                  style={{
                    opacity: 0.25 + itemT * 0.75,
                    transform: `translateY(${(1 - itemT) * 12}px)`,
                  }}
                  className="rounded-xl border border-[#FFD700]/30 bg-white/10 px-3 py-2 text-xs font-medium text-gray-100"
                >
                  {item}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-3">
            {Boolean(propsData.group_a) && (
              <div
                style={{
                  opacity: 0.25 + Math.min(1, cardAT) * 0.75,
                  transform: `translateY(${(1 - Math.min(1, cardAT)) * 16 + floatWave}px) scale(${0.88 + Math.min(1, cardAT) * 0.12})`,
                }}
                className="rounded-xl border border-[#FFD700]/70 bg-[#FFD700]/15 px-4 py-2.5 text-center shadow-md"
              >
                <div className="text-xs text-gray-200">Handball</div>
                <div className="text-2xl font-black text-[#FFD700]">15</div>
              </div>
            )}
            {Boolean(propsData.group_b) && (
              <div
                style={{
                  opacity: 0.25 + Math.min(1, cardBT) * 0.75,
                  transform: `translateY(${(1 - Math.min(1, cardBT)) * 16 - floatWave}px) scale(${0.88 + Math.min(1, cardBT) * 0.12})`,
                }}
                className="rounded-xl border border-sky-400/50 bg-sky-500/15 px-4 py-2.5 text-center shadow-md"
              >
                <div className="text-xs text-gray-200">Basketball</div>
                <div className="text-2xl font-black text-white">10</div>
              </div>
            )}
            {typeof propsData.both === 'number' && (
              <div
                style={{
                  opacity: 0.25 + Math.min(1, cardCT) * 0.75,
                  transform: `translateY(${(1 - Math.min(1, cardCT)) * 16 + floatWave * 0.6}px) scale(${0.88 + Math.min(1, cardCT) * 0.12})`,
                }}
                className="rounded-xl border-2 border-[#FEF08A] bg-[#FFD700] px-4 py-2.5 text-center text-[#111827] shadow-[0_0_20px_rgba(255,215,0,0.35)]"
              >
                <div className="text-xs font-bold">Les deux</div>
                <div className="text-2xl font-black">{propsData.both}</div>
              </div>
            )}
            {typeof propsData.total_codes === 'number' && (
              <div
                style={{
                  opacity: 0.25 + Math.min(1, cardAT) * 0.75,
                  transform: `scale(${0.9 + Math.min(1, cardAT) * 0.1})`,
                }}
                className="rounded-xl border border-[#FFD700] bg-white/10 px-5 py-3 text-center shadow-[0_0_20px_rgba(255,215,0,0.2)]"
              >
                <div className="text-xs text-gray-300">Codes possibles</div>
                <div className="text-2xl font-black text-[#FFD700]">
                  {sliderValues.n
                    ? Array.from({ length: sliderValues.n }, (_, i) => i + 1).reduce((a, b) => a * b, 1)
                    : propsData.total_codes}
                </div>
              </div>
            )}
            {typeof propsData.example === 'string' && (
              <div
                style={{
                  opacity: 0.25 + Math.min(1, cardBT) * 0.75,
                  transform: `translateY(${(1 - Math.min(1, cardBT)) * 12}px)`,
                }}
                className="max-w-md rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-sm text-gray-100"
              >
                {propsData.example}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="text-center text-xs text-gray-400">
        Ancré sur le programme officiel de Mathématiques 1ère D (Côte d&apos;Ivoire).
      </div>
    </div>
  );
};

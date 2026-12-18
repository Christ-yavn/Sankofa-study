import React, { useMemo, useState } from 'react';
import { Shuffle } from 'lucide-react';
import { easeOutBack, easeOutCubic, phase } from './motionUtils';

interface UrnSimProps {
  propsData: Record<string, unknown>;
  sliderValues: Record<string, number>;
  progress: number;
  isPlaying?: boolean;
}

type DrawMode = 'simultane' | 'sans_remise' | 'avec_remise';

function factorial(k: number): number {
  let r = 1;
  for (let i = 2; i <= k; i += 1) r *= i;
  return r;
}

function comb(n: number, p: number): number {
  if (p > n) return 0;
  return Math.round(factorial(n) / (factorial(p) * factorial(n - p)));
}

function perm(n: number, p: number): number {
  if (p > n) return 0;
  return Math.round(factorial(n) / factorial(n - p));
}

const BALL_COLORS = ['#FFD700', '#FFFFFF', '#F59E0B', '#E5E7EB', '#FDE047', '#CBD5E1', '#FACC15', '#F1F5F9'];

export const UrnSimScene: React.FC<UrnSimProps> = ({
  propsData,
  sliderValues,
  progress,
  isPlaying = false,
}) => {
  const [mode, setMode] = useState<DrawMode>('simultane');
  const [drawSeed, setDrawSeed] = useState<number>(1);

  const n = Math.min(8, Math.max(3, sliderValues.n ?? Number(propsData.n ?? 5)));
  const p = Math.min(mode === 'avec_remise' ? 4 : Math.min(4, n), Math.max(1, sliderValues.p ?? Number(propsData.p ?? 3)));

  const drawnBalls = useMemo(() => {
    const out: number[] = [];
    const pool = Array.from({ length: n }, (_, i) => i + 1);
    let seed = drawSeed * 17 + n * 7 + p * 3;
    for (let i = 0; i < p; i += 1) {
      seed = (seed * 31 + 13) % 997;
      if (mode === 'avec_remise') {
        out.push((seed % n) + 1);
      } else {
        const idx = seed % pool.length;
        out.push(pool[idx]);
        pool.splice(idx, 1);
      }
    }
    return out;
  }, [drawSeed, mode, n, p]);

  const count = mode === 'simultane' ? comb(n, p) : mode === 'sans_remise' ? perm(n, p) : n ** p;
  const formulaLabel =
    mode === 'simultane'
      ? `C(${n}, ${p}) = ${perm(n, p)} / ${p}! = ${count}`
      : mode === 'sans_remise'
      ? `A(${n}, ${p}) = ${count}`
      : `${n}^${p} = ${count}`;

  const sortedSet = [...drawnBalls].sort((a, b) => a - b);

  // Nombre de boules déjà sorties de l'urne en fonction du temps réel de la voix
  const extractedCount = isPlaying
    ? Math.min(p, Math.floor(phase(progress, 0.12, 0.72) * p) + (progress > 0.12 ? 1 : 0))
    : p;
  const proofT = easeOutCubic(phase(progress, 0.62, 0.88));
  const shakeAngle = isPlaying && progress < 0.16 ? Math.sin(progress * Math.PI * 36) * 5 : 0;

  return (
    <div className="flex h-full w-full flex-col justify-between p-4 pb-12 sm:p-5 sm:pb-14">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'simultane' as const, label: 'Simultané (C)' },
            { id: 'sans_remise' as const, label: 'Sans remise (A)' },
            { id: 'avec_remise' as const, label: 'Avec remise (n^p)' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setMode(item.id)}
              className={`rounded-md px-2.5 py-1 text-xs font-bold transition ${
                mode === item.id
                  ? 'bg-[#FFD700] text-[#111827] shadow-sm'
                  : 'bg-white/10 text-gray-200 hover:bg-white/20'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setDrawSeed((s) => s + 1)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFD700] px-3 py-1 text-xs font-bold text-[#111827] shadow-sm transition hover:bg-[#FACC15] active:scale-95"
        >
          <Shuffle className="h-3.5 w-3.5" />
          Simuler un tirage
        </button>
      </div>

      <div className="grid flex-1 grid-cols-1 items-center gap-4 py-1 sm:grid-cols-2">
        {/* Urne SVG avec brassage et extraction en direct */}
        <div className="flex flex-col items-center">
          <svg
            viewBox="0 0 220 142"
            className="h-32 w-48"
            style={{ transform: `rotate(${shakeAngle}deg)` }}
          >
            <defs>
              <linearGradient id="urnGlass" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="rgba(255,215,0,0.16)" />
                <stop offset="100%" stopColor="rgba(255,255,255,0.03)" />
              </linearGradient>
            </defs>
            <path
              d="M45 20 H175 L162 125 Q160 134 150 134 H70 Q60 134 58 125 Z"
              fill="url(#urnGlass)"
              stroke="#FFD700"
              strokeWidth="2.5"
            />
            {Array.from({ length: n }, (_, idx) => {
              const num = idx + 1;
              const col = idx % 4;
              const row = Math.floor(idx / 4);
              const bobY = isPlaying ? Math.sin(progress * Math.PI * 10 + idx * 1.3) * 3.2 : 0;
              const bobX = isPlaying ? Math.cos(progress * Math.PI * 8 + idx * 0.9) * 2.0 : 0;
              const drawnOrder = drawnBalls.indexOf(num);
              const isExtractedNow = drawnOrder !== -1 && drawnOrder < extractedCount;

              // Si la boule vient d'être tirée, elle s'élève hors de l'urne !
              const liftT =
                isExtractedNow && mode !== 'avec_remise'
                  ? easeOutCubic(phase(progress, 0.12 + drawnOrder * 0.16, 0.30 + drawnOrder * 0.16))
                  : 0;
              const cx = 74 + col * 24 + bobX;
              const cy = 108 - row * 28 + bobY - liftT * 68;
              const ballOpacity = isExtractedNow && mode !== 'avec_remise' ? Math.max(0.18, 1 - liftT * 0.82) : 1;

              return (
                <g key={num} opacity={ballOpacity}>
                  <circle
                    cx={cx}
                    cy={cy}
                    r="10.5"
                    fill={BALL_COLORS[idx % BALL_COLORS.length]}
                    stroke="#111827"
                    strokeWidth="1.2"
                  />
                  <text x={cx} y={cy + 3.8} textAnchor="middle" fill="#111827" fontSize="10" fontWeight="900">
                    {num}
                  </text>
                </g>
              );
            })}
          </svg>
          <span className="text-[11px] text-gray-300">Urne de {n} boules numérotées</span>
        </div>

        {/* Tirage extrait + preuve visuelle dynamique */}
        <div className="flex flex-col items-center gap-2.5">
          <div className="flex items-center gap-2.5">
            {drawnBalls.map((b, idx) => {
              const ballStart = 0.14 + (idx / Math.max(1, p)) * 0.48;
              const ballT = isPlaying ? easeOutBack(phase(progress, ballStart, ballStart + 0.18)) : 1;
              return (
                <div
                  key={`${drawSeed}-${idx}`}
                  style={{
                    opacity: Math.max(0.15, Math.min(1, ballT)),
                    transform: `translateY(${(1 - Math.min(1, ballT)) * 22}px) scale(${0.5 + Math.min(1.08, ballT) * 0.5})`,
                  }}
                  className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#FEF08A] bg-[#FFD700] text-base font-black text-[#111827] shadow-[0_0_18px_rgba(255,215,0,0.4)]"
                >
                  {b}
                </div>
              );
            })}
          </div>

          <div
            style={{
              opacity: isPlaying ? 0.3 + proofT * 0.7 : 1,
              transform: `translateY(${isPlaying ? (1 - proofT) * 10 : 0}px)`,
            }}
            className="flex flex-col items-center gap-1.5"
          >
            {mode === 'simultane' && p >= 2 ? (
              <div className="rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-center text-xs text-gray-200">
                <span className="font-mono text-[#FFD700]">
                  {`{${drawnBalls.join(', ')}} = {${[...drawnBalls].reverse().join(', ')}} = {${sortedSet.join(', ')}}`}
                </span>
                <div className="mt-0.5 text-[11px] text-gray-300">
                  L&apos;ordre ne compte pas → on divise par {p}! = {factorial(p)}
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-center text-xs text-gray-200">
                Tirage ordonné : <span className="font-mono text-[#FFD700]">({drawnBalls.join(', ')})</span>
              </div>
            )}

            <div className="rounded-lg bg-[#FFD700]/15 px-3 py-1 font-mono text-sm font-extrabold text-[#FFD700]">
              {formulaLabel}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

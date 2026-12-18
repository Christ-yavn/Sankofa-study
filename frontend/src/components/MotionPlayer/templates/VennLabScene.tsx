import React, { useState } from 'react';
import { easeOutBack, easeOutCubic, phase } from './motionUtils';

interface VennLabProps {
  propsData: Record<string, unknown>;
  sliderValues: Record<string, number>;
  progress: number;
  isPlaying?: boolean;
}

type HighlightRegion = 'none' | 'A' | 'B' | 'INTER' | 'UNION' | 'COMP';

export const VennLabScene: React.FC<VennLabProps> = ({
  propsData,
  sliderValues,
  progress,
  isPlaying = false,
}) => {
  const [manualRegion, setManualRegion] = useState<HighlightRegion | null>(null);

  const isProba = typeof propsData.p_a === 'number';
  const labelA = String(propsData.set_a_label ?? 'A');
  const labelB = String(propsData.set_b_label ?? 'B');

  // Chorégraphie automatique en temps réel selon l'avancement de la voix (sauf si l'élève clique manuellement)
  const autoRegion: HighlightRegion =
    progress < 0.22
      ? 'A'
      : progress < 0.44
      ? 'B'
      : progress < 0.66
      ? 'INTER'
      : progress < 0.86
      ? 'UNION'
      : 'COMP';
  const region: HighlightRegion = manualRegion ?? (isPlaying ? autoRegion : 'UNION');

  // Mode Probabilité
  const pA = isProba ? (sliderValues.n !== undefined ? sliderValues.n / 100 : Number(propsData.p_a ?? 0.33)) : 0;
  const pB = isProba ? Number(propsData.p_b ?? 0.15) : 0;
  const pInterRaw = isProba ? (sliderValues.p !== undefined ? sliderValues.p / 100 : Number(propsData.p_inter ?? 0.09)) : 0;
  const pInter = isProba ? Math.min(pInterRaw, pA, pB) : 0;
  const pUnion = isProba ? Math.max(0, Math.min(1, pA + pB - pInter)) : 0;
  const pComp = isProba ? Math.max(0, 1 - pUnion) : 0;

  // Mode Cardinal
  const cardU = !isProba ? Math.max(15, sliderValues.n ?? Number(propsData.card_u ?? 25)) : 25;
  const cardA = !isProba ? Math.min(cardU, Number(propsData.card_a ?? 15)) : 15;
  const cardB = !isProba ? Math.min(cardU, Number(propsData.card_b ?? 10)) : 10;
  const cardInter = !isProba
    ? Math.min(cardA, cardB, sliderValues.p ?? Number(propsData.card_inter ?? 5))
    : 5;
  const onlyA = Math.max(0, cardA - cardInter);
  const onlyB = Math.max(0, cardB - cardInter);
  const unionVal = onlyA + onlyB + cardInter;
  const outsideVal = Math.max(0, cardU - unionVal);

  const fmt = (v: number) => (isProba ? v.toFixed(2).replace('.', ',') : String(v));

  // Cinétique fluide 60fps : convergence des cercles + respiration subtile + apparition des compteurs
  const mergeT = easeOutBack(phase(progress, 0.0, 0.32));
  const breathe = isPlaying ? Math.sin(progress * Math.PI * 10) * 1.6 : 0;
  const cxA = 104 + mergeT * 44;
  const cxB = 296 - mergeT * 44;
  const radiusA = 68 + (region === 'A' || region === 'UNION' ? 2 + breathe : 0);
  const radiusB = 68 + (region === 'B' || region === 'UNION' ? 2 + breathe : 0);

  const numRevealA = easeOutCubic(phase(progress, 0.08, 0.25));
  const numRevealB = easeOutCubic(phase(progress, 0.22, 0.42));
  const numRevealInter = easeOutBack(phase(progress, 0.42, 0.6));
  const formulaReveal = easeOutCubic(phase(progress, 0.55, 0.8));

  const fillA =
    region === 'A' || region === 'UNION'
      ? 'rgba(255, 215, 0, 0.34)'
      : 'rgba(255, 255, 255, 0.07)';
  const fillB =
    region === 'B' || region === 'UNION'
      ? 'rgba(56, 189, 248, 0.28)'
      : 'rgba(255, 255, 255, 0.07)';
  const fillBg = region === 'COMP' ? 'rgba(255, 215, 0, 0.14)' : 'rgba(255, 255, 255, 0.02)';

  const buttons: Array<{ id: HighlightRegion; label: string }> = [
    { id: 'A', label: 'A' },
    { id: 'B', label: 'B' },
    { id: 'INTER', label: 'A ∩ B' },
    { id: 'UNION', label: 'A ∪ B' },
    { id: 'COMP', label: 'Extérieur' },
  ];

  // Particules d'élèves animées qui se déplacent dans la zone d'intersection
  const orbitAngle = progress * Math.PI * 6;

  return (
    <div className="flex h-full w-full flex-col justify-between p-4 pb-12 sm:p-5 sm:pb-14">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[#FFD700]">
          {isProba ? 'Diagramme de Probabilités' : `Univers Ω : ${cardU} élèves`}
        </span>
        <div className="flex flex-wrap gap-1.5">
          {buttons.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setManualRegion((prev) => (prev === b.id ? null : b.id))}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                region === b.id
                  ? 'bg-[#FFD700] text-[#111827] shadow-sm'
                  : 'bg-white/10 text-gray-200 hover:bg-white/20'
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-1 items-center justify-center">
        <svg viewBox="0 0 420 215" className="h-full max-h-[225px] w-full max-w-[460px]">
          <defs>
            <filter id="vennGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <clipPath id="clipCircleA">
              <circle cx={cxA} cy="110" r={radiusA} />
            </clipPath>
          </defs>

          <rect
            x="10"
            y="8"
            width="400"
            height="196"
            rx="16"
            fill={fillBg}
            stroke={region === 'COMP' ? '#FFD700' : '#334155'}
            strokeWidth={region === 'COMP' ? '2.5' : '1.5'}
          />
          <text x="24" y="28" fill="#94A3B8" fontSize="11" fontWeight="700">
            Ω = {isProba ? '1,00' : cardU}
          </text>
          <text
            x="396"
            y="192"
            textAnchor="end"
            fill={region === 'COMP' ? '#FFD700' : '#CBD5E1'}
            fontSize="12"
            fontWeight="700"
          >
            Aucun : {isProba ? fmt(pComp) : outsideVal}
          </text>

          {/* Cercle A */}
          <circle
            cx={cxA}
            cy="110"
            r={radiusA}
            fill={fillA}
            stroke={region === 'A' || region === 'UNION' ? '#FFD700' : '#E2E8F0'}
            strokeWidth={region === 'A' || region === 'UNION' ? '3' : '2'}
            filter={region === 'A' ? 'url(#vennGlow)' : undefined}
          />

          {/* Cercle B */}
          <circle
            cx={cxB}
            cy="110"
            r={radiusB}
            fill={fillB}
            stroke={region === 'B' || region === 'UNION' ? '#38BDF8' : '#93C5FD'}
            strokeWidth={region === 'B' || region === 'UNION' ? '3' : '2'}
            filter={region === 'B' ? 'url(#vennGlow)' : undefined}
          />

          {/* Zone d'intersection réelle par clipPath (exacte géométriquement) */}
          <circle
            cx={cxB}
            cy="110"
            r={radiusB}
            clipPath="url(#clipCircleA)"
            fill={region === 'INTER' ? 'rgba(255, 215, 0, 0.78)' : 'rgba(255, 215, 0, 0.22)'}
            filter={region === 'INTER' ? 'url(#vennGlow)' : undefined}
          />

          {/* Points lumineux cinétiques dans l'intersection */}
          {mergeT > 0.75 &&
            [0, 1, 2].map((dotIdx) => {
              const ang = orbitAngle + (dotIdx * Math.PI * 2) / 3;
              const px = (cxA + cxB) / 2 + Math.cos(ang) * 10;
              const py = 110 + Math.sin(ang) * 28;
              return (
                <circle
                  key={dotIdx}
                  cx={px}
                  cy={py}
                  r="2.6"
                  fill={region === 'INTER' ? '#111827' : '#FFD700'}
                  opacity="0.7"
                />
              );
            })}

          {/* Libellés & Compteurs dynamiques */}
          <g opacity={Math.max(0.25, numRevealA)}>
            <text x={cxA - 28} y="96" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="600">
              {labelA.split(' ')[0]} seul
            </text>
            <text x={cxA - 28} y="122" textAnchor="middle" fill="#FFD700" fontSize="19" fontWeight="800">
              {isProba ? fmt(Math.max(0, pA - pInter)) : onlyA}
            </text>
          </g>

          <g opacity={Math.max(0.25, numRevealInter)}>
            <text
              x={(cxA + cxB) / 2}
              y="98"
              textAnchor="middle"
              fill={region === 'INTER' ? '#111827' : '#E2E8F0'}
              fontSize="10"
              fontWeight="700"
            >
              Les deux
            </text>
            <text
              x={(cxA + cxB) / 2}
              y="123"
              textAnchor="middle"
              fill={region === 'INTER' ? '#111827' : '#FFD700'}
              fontSize="20"
              fontWeight="900"
            >
              {isProba ? fmt(pInter) : cardInter}
            </text>
          </g>

          <g opacity={Math.max(0.25, numRevealB)}>
            <text x={cxB + 28} y="96" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="600">
              {labelB.split(' ')[0]} seul
            </text>
            <text x={cxB + 28} y="122" textAnchor="middle" fill="#38BDF8" fontSize="19" fontWeight="800">
              {isProba ? fmt(Math.max(0, pB - pInter)) : onlyB}
            </text>
          </g>
        </svg>
      </div>

      <div
        className="flex flex-wrap items-center justify-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs sm:text-sm"
        style={{
          opacity: 0.45 + formulaReveal * 0.55,
          transform: `translateY(${(1 - formulaReveal) * 8}px)`,
        }}
      >
        {isProba ? (
          <span className="font-mono text-white">
            P(A ∪ B) = {fmt(pA)} + {fmt(pB)} − <span className="text-amber-300">{fmt(pInter)}</span> ={' '}
            <strong className="text-[#FFD700]">{fmt(pUnion)}</strong>
          </span>
        ) : (
          <span className="font-mono text-white">
            Card(A ∪ B) = {cardA} + {cardB} − <span className="text-amber-300">{cardInter}</span> ={' '}
            <strong className="text-[#FFD700]">{unionVal}</strong> → Extérieur :{' '}
            <strong className="text-[#FFD700]">{outsideVal}</strong>
          </span>
        )}
      </div>
    </div>
  );
};

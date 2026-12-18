import React from 'react';
import type { SceneTemplateProps } from './index';
import { clamp01, easeOutCubic } from './motionUtils';

const stageProgress = (p: number, start: number, end: number) => clamp01((p - start) / Math.max(0.001, end - start));

/**
 * 7e template Motion Design 60 fps : Graphes mathématiques interactifs
 * Couvre les nouvelles leçons de 1ère D : parabole, parité, asymptotes, tangente,
 * barycentre, courbe cubique, cercle trigonométrique, suites, cube 3D et histogramme.
 */
export const FunctionGraphScene: React.FC<SceneTemplateProps> = ({
  propsData,
  sliderValues,
  progress,
}) => {
  const mode = String(propsData.mode ?? 'parabola');
  const title = String(propsData.title ?? 'Représentation graphique interactive');
  const highlight = String(propsData.highlight ?? '');

  const pDraw = easeOutCubic(stageProgress(progress, 0.04, 0.65));
  const pAnnot = easeOutCubic(stageProgress(progress, 0.52, 0.95));
  const pulse = 0.5 + 0.5 * Math.sin(progress * Math.PI * 6);

  const renderVisual = () => {
    // 1. Cercle trigonométrique (L10)
    if (mode === 'trig_circle') {
      const deg = Number(sliderValues.angle ?? propsData.angle ?? 60);
      const rad = ((deg * pDraw) * Math.PI) / 180;
      const cx = 210;
      const cy = 128;
      const r = 82;
      const px = cx + r * Math.cos(rad);
      const py = cy - r * Math.sin(rad);
      const cosVal = Math.cos((deg * Math.PI) / 180).toFixed(2);
      const sinVal = Math.sin((deg * Math.PI) / 180).toFixed(2);

      return (
        <>
          <line x1={cx - 105} y1={cy} x2={cx + 105} y2={cy} stroke="#475569" strokeWidth="1.5" />
          <line x1={cx} y1={cy - 102} x2={cx} y2={cy + 102} stroke="#475569" strokeWidth="1.5" />
          <circle cx={cx} cy={cy} r={r} fill="none" stroke="#94A3B8" strokeWidth="2" />
          {/* Projection cos et sin */}
          <line x1={px} y1={py} x2={px} y2={cy} stroke="#38BDF8" strokeWidth="2" strokeDasharray="4 4" />
          <line x1={px} y1={py} x2={cx} y2={py} stroke="#FACC15" strokeWidth="2" strokeDasharray="4 4" />
          {/* Rayon */}
          <line x1={cx} y1={cy} x2={px} y2={py} stroke="#FFD700" strokeWidth="3" />
          <circle cx={px} cy={py} r={6 + pulse * 1.5} fill="#FFD700" stroke="#0F172A" strokeWidth="2" />
          <text x={cx + 112} y={cy + 4} fill="#94A3B8" fontSize="11" fontWeight="700">cos x</text>
          <text x={cx - 16} y={cy - 108} fill="#94A3B8" fontSize="11" fontWeight="700">sin x</text>
          <g opacity={pAnnot}>
            <rect x="332" y="56" width="166" height="122" rx="12" fill="#1E293B" stroke="#334155" />
            <text x="346" y="82" fill="#FFD700" fontSize="13" fontWeight="800">Angle : {deg}°</text>
            <text x="346" y="108" fill="#38BDF8" fontSize="12" fontWeight="700">cos(x) = {cosVal}</text>
            <text x="346" y="130" fill="#FACC15" fontSize="12" fontWeight="700">sin(x) = {sinVal}</text>
            <text x="346" y="158" fill="#CBD5E1" fontSize="11">cos²(x) + sin²(x) = 1</text>
          </g>
        </>
      );
    }

    // 2. Barycentre (L7)
    if (mode === 'barycentre') {
      const a = Number(sliderValues.alpha ?? propsData.alpha ?? 2);
      const b = Number(sliderValues.beta ?? propsData.beta ?? 1);
      const ax = 95;
      const bx = 425;
      const y = 135;
      const ratio = a + b !== 0 ? b / (a + b) : 0.5;
      const gx = ax + (bx - ax) * ratio * pDraw;

      return (
        <>
          <line x1={ax} y1={y} x2={bx} y2={y} stroke="#64748B" strokeWidth="4" strokeLinecap="round" />
          <line x1={ax} y1={y} x2={gx} y2={y} stroke="#FFD700" strokeWidth="4" />
          <circle cx={ax} cy={y} r={14 + a * 1.5} fill="#38BDF8" />
          <text x={ax} y={y + 4} textAnchor="middle" fill="#0F172A" fontSize="12" fontWeight="800">A({a})</text>
          <circle cx={bx} cy={y} r={14 + b * 1.5} fill="#F472B6" />
          <text x={bx} y={y + 4} textAnchor="middle" fill="#0F172A" fontSize="12" fontWeight="800">B({b})</text>
          {/* Point d'équilibre G */}
          <polygon points={`${gx},${y + 12} ${gx - 12},${y + 34} ${gx + 12},${y + 34}`} fill="#FFD700" />
          <circle cx={gx} cy={y} r={8 + pulse * 1.5} fill="#FFD700" stroke="#0F172A" strokeWidth="2.5" />
          <text x={gx} y={y - 18} textAnchor="middle" fill="#FFD700" fontSize="14" fontWeight="800">G</text>
          <text x="260" y="205" textAnchor="middle" fill="#E2E8F0" fontSize="12" fontWeight="700" opacity={pAnnot}>
            {a}·GA + {b}·GB = 0  ⇒  G est plus proche du point le plus lourd
          </text>
        </>
      );
    }

    // 3. Suite numérique (L12)
    if (mode === 'sequence') {
      const r = Number(sliderValues.r ?? propsData.r ?? 3);
      const u0 = 2;
      const terms = [0, 1, 2, 3, 4, 5].map((n) => ({ n, val: u0 + n * r }));
      const maxVal = Math.max(20, ...terms.map((t) => Math.abs(t.val)));

      return (
        <>
          <line x1="65" y1="205" x2="465" y2="205" stroke="#475569" strokeWidth="1.5" />
          <line x1="65" y1="40" x2="65" y2="205" stroke="#475569" strokeWidth="1.5" />
          {terms.map((t, idx) => {
            const localP = easeOutCubic(clamp01(pDraw * terms.length - idx * 0.65));
            const x = 105 + idx * 62;
            const h = (Math.max(1, t.val) / maxVal) * 140 * localP;
            const y = 205 - h;
            return (
              <g key={t.n}>
                <rect x={x - 16} y={y} width="32" height={h} rx="6" fill="#FFD700" fillOpacity={0.22 + idx * 0.12} stroke="#FFD700" strokeWidth="1.5" />
                <circle cx={x} cy={y} r="5" fill="#FFD700" />
                <text x={x} y={y - 10} textAnchor="middle" fill="#F8FAFC" fontSize="11" fontWeight="800" opacity={localP}>
                  {t.val}
                </text>
                <text x={x} y="222" textAnchor="middle" fill="#94A3B8" fontSize="11">u{t.n}</text>
              </g>
            );
          })}
          <text x="455" y="55" textAnchor="end" fill="#38BDF8" fontSize="12" fontWeight="700" opacity={pAnnot}>
            Raison r = +{r} · Progression constante
          </text>
        </>
      );
    }

    // 4. Cube 3D orthogonalité (L13)
    if (mode === 'space_cube') {
      return (
        <>
          <g stroke="#64748B" strokeWidth="2" fill="none">
            {/* Face arrière */}
            <rect x="200" y="52" width="130" height="115" strokeDasharray="5 5" />
            {/* Face avant */}
            <rect x="145" y="92" width="130" height="115" stroke="#CBD5E1" strokeWidth="2.5" />
            {/* Arêtes fuyantes */}
            <line x1="145" y1="92" x2="200" y2="52" stroke="#CBD5E1" />
            <line x1="275" y1="92" x2="330" y2="52" stroke="#CBD5E1" />
            <line x1="275" y1="207" x2="330" y2="167" stroke="#CBD5E1" />
            <line x1="145" y1="207" x2="200" y2="167" strokeDasharray="5 5" />
          </g>
          {/* Plan de base mis en évidence */}
          <polygon points="145,207 275,207 330,167 200,167" fill="#38BDF8" fillOpacity={0.18 * pDraw} />
          {/* Droite verticale orthogonale */}
          <line x1="145" y1="207" x2="145" y2={207 - 115 * pDraw} stroke="#FFD700" strokeWidth="4" />
          {/* Symbole angle droit */}
          <polyline points="145,193 160,193 160,207" fill="none" stroke="#FFD700" strokeWidth="2.5" opacity={pAnnot} />
          <text x="128" y="96" fill="#FFD700" fontSize="12" fontWeight="800">E</text>
          <text x="128" y="212" fill="#FFD700" fontSize="12" fontWeight="800">A</text>
          <text x="282" y="212" fill="#38BDF8" fontSize="12" fontWeight="800">B</text>
          <text x="338" y="170" fill="#38BDF8" fontSize="12" fontWeight="800">C</text>
          <text x="360" y="108" fill="#F8FAFC" fontSize="12" fontWeight="700" opacity={pAnnot}>(AE) ⊥ (AB)</text>
          <text x="360" y="128" fill="#F8FAFC" fontSize="12" fontWeight="700" opacity={pAnnot}>(AE) ⊥ (AD)</text>
          <text x="360" y="152" fill="#FFD700" fontSize="12" fontWeight="800" opacity={pAnnot}>⇒ (AE) ⊥ Plan (ABCD)</text>
        </>
      );
    }

    // 5. Histogramme Statistique (L15)
    if (mode === 'histogram') {
      const bars = [
        { label: '[4;8[', eff: 6 },
        { label: '[8;12[', eff: 16 },
        { label: '[12;16[', eff: 12 },
        { label: '[16;20]', eff: 6 },
      ];
      return (
        <>
          <line x1="80" y1="200" x2="450" y2="200" stroke="#475569" strokeWidth="1.5" />
          <line x1="80" y1="45" x2="80" y2="200" stroke="#475569" strokeWidth="1.5" />
          {bars.map((b, i) => {
            const lp = easeOutCubic(clamp01(pDraw * 4 - i * 0.5));
            const h = (b.eff / 18) * 140 * lp;
            const x = 105 + i * 82;
            const isMode = i === 1;
            return (
              <g key={b.label}>
                <rect
                  x={x}
                  y={200 - h}
                  width="64"
                  height={h}
                  rx="6"
                  fill={isMode ? '#FFD700' : '#38BDF8'}
                  fillOpacity={isMode ? 0.9 : 0.45}
                />
                <text x={x + 32} y={192 - h} textAnchor="middle" fill="#F8FAFC" fontSize="12" fontWeight="800" opacity={lp}>
                  {b.eff}
                </text>
                <text x={x + 32} y="218" textAnchor="middle" fill="#CBD5E1" fontSize="11">
                  {b.label}
                </text>
              </g>
            );
          })}
          {/* Ligne de moyenne */}
          <line x1="260" y1="55" x2="260" y2="200" stroke="#F43F5E" strokeWidth="2.5" strokeDasharray="5 4" opacity={pAnnot} />
          <text x="268" y="68" fill="#FDA4AF" fontSize="11" fontWeight="800" opacity={pAnnot}>Moyenne x̄ = 11,8</text>
        </>
      );
    }

    // 6. Graphe cartésien général : parabole (L1), tangente (L6), asymptote (L4/L8), cubique (L9), parité (L3)
    const ox = 260;
    const oy = 148;
    const x0 = Number(sliderValues.x0 ?? propsData.x0 ?? 1);
    const pts: string[] = [];
    const totalSamples = 64;
    const drawnSamples = Math.max(2, Math.floor(totalSamples * pDraw));

    for (let i = 0; i <= drawnSamples; i += 1) {
      const t = -4.2 + (8.4 * i) / totalSamples;
      let yMath = 0;
      if (mode === 'parabola') {
        yMath = 0.45 * t * t - 1.4 * t - 1.2;
      } else if (mode === 'parity') {
        yMath = 0.35 * t * t - 1.5;
      } else if (mode === 'cubic') {
        yMath = 0.14 * t * t * t - 0.9 * t;
      } else if (mode === 'asymptote' || mode === 'asymptote_horiz') {
        const denom = t - 1;
        if (Math.abs(denom) < 0.28) continue;
        yMath = mode === 'asymptote_horiz' ? 2 + 1.2 / denom : 1.3 / denom;
        if (Math.abs(yMath) > 4.5) continue;
      } else {
        // tangent
        yMath = 0.42 * t * t - 1.0;
      }
      const sx = ox + t * 42;
      const sy = oy - yMath * 24;
      if (sy > 26 && sy < 224) {
        pts.push(`${sx.toFixed(1)},${sy.toFixed(1)}`);
      }
    }

    const tx = ox + x0 * 42;
    const ty = oy - (0.42 * x0 * x0 - 1.0) * 24;
    const slope = 0.84 * x0;

    return (
      <>
        {/* Grille douce */}
        <g stroke="#1E293B" strokeWidth="1">
          {[92, 176, 344, 428].map((gx) => (
            <line key={gx} x1={gx} y1="30" x2={gx} y2="222" />
          ))}
          {[76, 112, 184].map((gy) => (
            <line key={gy} x1="65" y1={gy} x2="455" y2={gy} />
          ))}
        </g>
        {/* Axes */}
        <line x1="65" y1={oy} x2="455" y2={oy} stroke="#64748B" strokeWidth="1.8" />
        <line x1={ox} y1="30" x2={ox} y2="222" stroke="#64748B" strokeWidth="1.8" />
        <text x="448" y={oy - 6} fill="#94A3B8" fontSize="11" fontWeight="700">x</text>
        <text x={ox + 8} y="42" fill="#94A3B8" fontSize="11" fontWeight="700">y</text>

        {/* Asymptotes éventuelles */}
        {(mode === 'asymptote' || mode === 'asymptote_horiz') && (
          <>
            <line x1={ox + 42} y1="32" x2={ox + 42} y2="220" stroke="#F43F5E" strokeWidth="2" strokeDasharray="6 4" opacity={pAnnot} />
            {mode === 'asymptote_horiz' && (
              <line x1="70" y1={oy - 48} x2="450" y2={oy - 48} stroke="#38BDF8" strokeWidth="2" strokeDasharray="6 4" opacity={pAnnot} />
            )}
          </>
        )}

        {/* Courbe principale */}
        {pts.length > 1 && (
          <polyline
            points={pts.join(' ')}
            fill="none"
            stroke="#FFD700"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Tangente mobile pour L6 */}
        {mode === 'tangent' && (
          <g opacity={pAnnot}>
            <line
              x1={tx - 75}
              y1={ty + slope * 75 * (24 / 42)}
              x2={tx + 75}
              y2={ty - slope * 75 * (24 / 42)}
              stroke="#38BDF8"
              strokeWidth="2.5"
            />
            <circle cx={tx} cy={ty} r={6 + pulse * 1.5} fill="#38BDF8" stroke="#0F172A" strokeWidth="2" />
            <text x={tx + 12} y={ty - 10} fill="#38BDF8" fontSize="11" fontWeight="800">
              f&apos;({x0}) = {(2 * x0).toFixed(1)}
            </text>
          </g>
        )}

        {/* Racines de la parabole (L1) */}
        {mode === 'parabola' && (
          <g opacity={pAnnot}>
            <circle cx={ox - 0.7 * 42} cy={oy} r="5.5" fill="#38BDF8" />
            <circle cx={ox + 3.8 * 42} cy={oy} r="5.5" fill="#38BDF8" />
            <text x="90" y="54" fill="#FFD700" fontSize="12" fontWeight="800">Δ &gt; 0 : 2 racines réelles</text>
          </g>
        )}
      </>
    );
  };

  return (
    <div className="flex h-full w-full flex-col items-center justify-between p-3 text-white sm:p-4">
      <div className="flex w-full items-center justify-between gap-2">
        <span className="rounded-full bg-[#FFD700]/20 px-3 py-1 text-[11px] font-extrabold text-[#FFD700]">
          {title}
        </span>
        {highlight && (
          <span className="hidden rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-slate-200 sm:inline">
            {highlight}
          </span>
        )}
      </div>

      <svg
        viewBox="0 0 520 245"
        className="h-52 w-full max-w-xl sm:h-60"
        role="img"
        aria-label={title}
      >
        {renderVisual()}
      </svg>
    </div>
  );
};

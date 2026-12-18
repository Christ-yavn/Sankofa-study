import React, { useState } from 'react';
import { AlertTriangle, Coins, FlaskConical, Scale } from 'lucide-react';
import abResults from '../../data/ab_simulation_results.json';
import biasResults from '../../data/bias_audit_results.json';
import econResults from '../../data/economic_model_results.json';

export const ScienceEconomyPanel: React.FC = () => {
  const [selectedScale, setSelectedScale] = useState<number>(100_000);
  const [crisisMode, setCrisisMode] = useState<boolean>(false);

  const scaleRow =
    econResults.scales.find((r) => r.scale === selectedScale) ?? econResults.scales[1];

  const activeSankofa = crisisMode
    ? scaleRow.sankofa_crisis_minus_80
    : scaleRow.sankofa_standard;

  // Coordonnées SVG pour la courbe A/B
  const w = 520;
  const h = 190;
  const padL = 40;
  const padR = 16;
  const padT = 18;
  const padB = 28;
  const sx = (i: number) => padL + (i / (abResults.control_curve.length - 1)) * (w - padL - padR);
  const sy = (v: number) => padT + (1 - v) * (h - padT - padB);
  const ctrlPts = abResults.control_curve.map((v, i) => `${sx(i).toFixed(1)},${sy(v).toFixed(1)}`).join(' ');
  const treatPts = abResults.treatment_curve.map((v, i) => `${sx(i).toFixed(1)},${sy(v).toFixed(1)}`).join(' ');

  return (
    <div className="space-y-5">
      {/* Scénarios 2 & 3 : Simulation A/B & Audit d'Équité */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs lg:col-span-7">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <span className="rounded-full bg-[#111827] px-2.5 py-0.5 text-[10px] font-extrabold text-[#FFD700]">
                Simulation A/B · N={abResults.n_total} synthétiques (seed={abResults.seed})
              </span>
              <h2 className="mt-1.5 text-base font-extrabold text-[#111827]">
                Courbes de Maîtrise (Contrôle vs Sankofa Causal-BKT)
              </h2>
            </div>
            <FlaskConical className="h-5 w-5 text-[#111827]" />
          </div>

          <svg viewBox={`0 0 ${w} ${h}`} className="w-full rounded-xl bg-[#F9FAFB] p-1">
            {[0.25, 0.5, 0.75, 1].map((t) => (
              <g key={t}>
                <line
                  x1={padL}
                  y1={sy(t)}
                  x2={w - padR}
                  y2={sy(t)}
                  stroke="#E5E7EB"
                  strokeDasharray="3 3"
                />
                <text x={padL - 6} y={sy(t) + 3} textAnchor="end" fontSize="9" fill="#6B7280">
                  {Math.round(t * 100)}%
                </text>
              </g>
            ))}
            <polyline fill="none" stroke="#6B7280" strokeWidth="2" strokeDasharray="5 3" points={ctrlPts} />
            <polyline fill="none" stroke="#111827" strokeWidth="3.5" points={treatPts} />
            <polyline fill="none" stroke="#FFD700" strokeWidth="1.8" points={treatPts} />
          </svg>

          <div className="mt-3 grid grid-cols-3 gap-2.5 text-center text-xs">
            <div className="rounded-xl bg-[#F9FAFB] p-2.5">
              <span className="text-[11px] text-gray-500">Gain maîtrise</span>
              <p className="text-base font-black text-[#16A34A]">
                +{abResults.mastery_gain_points} pts
              </p>
            </div>
            <div className="rounded-xl bg-[#F9FAFB] p-2.5">
              <span className="text-[11px] text-gray-500">Cohen&apos;s d</span>
              <p className="text-base font-black text-[#111827]">{abResults.cohens_d}</p>
            </div>
            <div className="rounded-xl bg-[#F9FAFB] p-2.5">
              <span className="text-[11px] text-gray-500">Décrochage</span>
              <p className="text-base font-black text-[#111827]">
                -{abResults.wheel_spinning_reduction_pct} %
              </p>
            </div>
          </div>
          <p className="mt-2 font-mono text-[11px] text-gray-500">
            t-test de Welch : t = {abResults.welch_t_stat} · p = {abResults.p_value}
          </p>
        </section>

        {/* Audit d'équité Urbain vs Rural */}
        <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs lg:col-span-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <span className="rounded-full bg-[#16A34A]/15 px-2.5 py-0.5 text-[10px] font-extrabold text-[#16A34A]">
                Règle 4/5 validée (DI ≥ 0,80)
              </span>
              <h2 className="mt-1.5 text-base font-extrabold text-[#111827]">
                Audit d&apos;Équité Urbain vs Rural
              </h2>
            </div>
            <Scale className="h-5 w-5 text-[#111827]" />
          </div>

          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-[#F9FAFB] p-3">
                <span className="text-gray-500">Urbain (n={biasResults.urbain.count})</span>
                <p className="mt-1 text-lg font-black text-[#111827]">
                  {(biasResults.urbain.mean_mastery * 100).toFixed(1)} %
                </p>
              </div>
              <div className="rounded-xl bg-[#FFD700]/20 p-3">
                <span className="text-[#374151]">Rural (n={biasResults.rural.count})</span>
                <p className="mt-1 text-lg font-black text-[#111827]">
                  {(biasResults.rural.mean_mastery * 100).toFixed(1)} %
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-[#E5E7EB] p-3 space-y-1.5">
              <div className="flex justify-between">
                <span className="text-gray-600">Disparate Impact Ratio</span>
                <span className="font-mono font-extrabold text-[#16A34A]">
                  {biasResults.disparate_impact_ratio}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">Equal Opportunity Difference</span>
                <span className="font-mono font-extrabold text-[#111827]">
                  {biasResults.equal_opportunity_difference}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">Écart maîtrise Urbain/Rural</span>
                <span className="font-mono font-bold text-[#111827]">
                  {biasResults.mastery_gap_points} pts
                </span>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Scénario 5 : Simulateur Économique Interactif & Crise Budgétaire -80 % */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="rounded-full bg-[#111827] px-2.5 py-0.5 text-[10px] font-extrabold text-[#FFD700]">
              Scénario 5 — Viabilité Économique &amp; Crise Budgétaire (-80 %)
            </span>
            <h2 className="mt-1.5 text-base font-extrabold text-[#111827]">
              Simulateur de Coût Annuel par Élève (1 USD = {econResults.fx_fcfa_per_usd} FCFA)
            </h2>
          </div>
          <Coins className="h-5 w-5 text-[#111827]" />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {econResults.scales.map((row) => (
              <button
                key={row.scale}
                type="button"
                onClick={() => setSelectedScale(row.scale)}
                className={`rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                  selectedScale === row.scale
                    ? 'bg-[#111827] text-[#FFD700]'
                    : 'border border-[#E5E7EB] bg-[#F9FAFB] text-[#111827] hover:bg-gray-100'
                }`}
              >
                {row.scale_label} élèves
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setCrisisMode((c) => !c)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-black transition ${
              crisisMode
                ? 'bg-[#EA580C] text-white shadow-sm'
                : 'border-2 border-[#111827] bg-[#FFD700] text-[#111827]'
            }`}
          >
            <AlertTriangle className="h-4 w-4" />
            <span>
              {crisisMode ? 'Crise Budgétaire (-80 %) ACTIVE' : 'Activer Crise Budgétaire (-80 %)'}
            </span>
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-4">
            <p className="text-xs font-bold uppercase text-gray-500">
              Référence : API Propriétaire Cloud
            </p>
            <p className="mt-2 text-2xl font-black text-gray-600">
              {scaleRow.proprietary_cloud.cost_per_student_fcfa.toLocaleString('fr-FR')} FCFA / an
            </p>
            <p className="text-xs font-semibold text-gray-500">
              ${scaleRow.proprietary_cloud.cost_per_student_usd.toFixed(2)} USD par élève
            </p>
          </div>

          <div
            className={`rounded-2xl border-2 p-4 ${
              crisisMode
                ? 'border-[#EA580C] bg-[#EA580C]/5'
                : 'border-[#111827] bg-[#FFD700]/20'
            }`}
          >
            <p className="text-xs font-extrabold uppercase text-[#111827]">
              {crisisMode ? 'Sankofa Mode Crise Budgétaire (-80 %)' : 'Sankofa Standard (Souverain)'}
            </p>
            <p className="mt-2 text-2xl font-black text-[#111827]">
              {activeSankofa.cost_per_student_fcfa.toLocaleString('fr-FR')} FCFA / an
            </p>
            <p className="text-xs font-bold text-[#374151]">
              ${activeSankofa.cost_per_student_usd.toFixed(2)} USD par élève
            </p>
          </div>
        </div>

        {crisisMode && (
          <div className="mt-4 rounded-xl border border-[#EA580C]/40 bg-[#EA580C]/10 p-3.5 text-xs leading-relaxed text-[#111827]">
            <strong>Stratégie de continuité (-80 % budget) : </strong>
            {scaleRow.sankofa_crisis_minus_80.continuity_strategy_fr}
          </div>
        )}
      </section>
    </div>
  );
};

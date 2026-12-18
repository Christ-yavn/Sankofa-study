import React, { useMemo } from 'react';
import katex from 'katex';
import { easeOutBack, easeOutCubic, phase } from './motionUtils';

interface StepFormulaProps {
  propsData: Record<string, unknown>;
  sliderValues: Record<string, number>;
  progress: number;
  isPlaying?: boolean;
}

export const StepFormulaScene: React.FC<StepFormulaProps> = ({
  propsData,
  sliderValues,
  progress,
  isPlaying = false,
}) => {
  const formulaLatex = String(propsData.formula_latex ?? 'C_n^p = \\frac{n!}{p!(n-p)!}');
  const steps = Array.isArray(propsData.steps)
    ? (propsData.steps as string[])
    : Array.isArray(propsData.comparison)
    ? (propsData.comparison as string[])
    : [];
  const scenario = propsData.scenario ? String(propsData.scenario) : 'Formule officielle commentée';

  const renderedFormula = useMemo(() => {
    try {
      return katex.renderToString(formulaLatex, {
        displayMode: true,
        throwOnError: false,
      });
    } catch {
      return formulaLatex;
    }
  }, [formulaLatex]);

  const formulaT = easeOutBack(phase(progress, 0.0, 0.25));
  const activeStepIdx = steps.length > 0 ? Math.min(steps.length - 1, Math.floor(progress * steps.length)) : -1;

  const activeSliderNote =
    sliderValues.n !== undefined || sliderValues.p !== undefined
      ? `Paramètres manipulés : ${Object.entries(sliderValues)
          .map(([k, v]) => `${k} = ${v}`)
          .join(' • ')}`
      : null;

  return (
    <div className="flex h-full w-full flex-col justify-between p-4 pb-12 sm:p-6 sm:pb-14">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[#FFD700]">
          {scenario}
        </span>
        {activeSliderNote && (
          <span className="rounded-full bg-[#FFD700]/15 px-2.5 py-0.5 font-mono text-xs text-[#FFD700]">
            {activeSliderNote}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-3.5">
        {/* Formule KaTeX avec entrée dynamique et halo doré subtil */}
        <div
          style={{
            opacity: 0.35 + Math.min(1, formulaT) * 0.65,
            transform: `scale(${0.9 + Math.min(1.03, formulaT) * 0.1})`,
          }}
          className="relative w-full max-w-xl overflow-x-auto rounded-2xl border border-[#FFD700]/65 bg-white/10 px-4 py-3.5 text-center text-white shadow-[0_0_28px_rgba(255,215,0,0.16)]"
          dangerouslySetInnerHTML={{ __html: renderedFormula }}
        />

        {steps.length > 0 && (
          <div className="flex w-full max-w-xl flex-col gap-2">
            {steps.map((step, idx) => {
              const stepStart = 0.15 + (idx / steps.length) * 0.68;
              const stepT = easeOutCubic(phase(progress, stepStart, stepStart + 0.18));
              const isCurrent = isPlaying && idx === activeStepIdx;

              return (
                <div
                  key={idx}
                  style={{
                    opacity: 0.25 + stepT * 0.75,
                    transform: `translateX(${(1 - stepT) * -18}px) scale(${isCurrent ? 1.02 : 1})`,
                  }}
                  className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs sm:text-sm ${
                    isCurrent
                      ? 'border-[#FFD700] bg-[#FFD700]/18 text-white shadow-[0_0_16px_rgba(255,215,0,0.22)]'
                      : stepT > 0.5
                      ? 'border-[#FFD700]/35 bg-white/10 text-white'
                      : 'border-white/5 bg-white/5 text-gray-400'
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-black ${
                      isCurrent
                        ? 'bg-[#FFD700] text-[#111827] ring-2 ring-[#FEF08A]'
                        : 'bg-[#FFD700]/80 text-[#111827]'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <span className={isCurrent ? 'font-semibold text-white' : ''}>{step}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

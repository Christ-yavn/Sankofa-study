import React, { useMemo } from 'react';
import katex from 'katex';
import { BookOpen, Sparkles } from 'lucide-react';
import type { SceneTemplateProps } from './index';

function renderLatexHtml(formula: string): string {
  try {
    return katex.renderToString(formula, {
      throwOnError: false,
      displayMode: false,
      strict: 'ignore',
    });
  } catch {
    return formula;
  }
}

export const RichCourseBoardScene: React.FC<SceneTemplateProps> = ({
  propsData,
  progress,
  isPlaying = false,
}) => {
  const badge = String(propsData.badge ?? 'Cours Officiel · Mon École à la Maison');
  const title = String(propsData.title ?? 'Développement pas à pas');
  const figureUrl = typeof propsData.figure_url === 'string' && propsData.figure_url.trim()
    ? propsData.figure_url.trim()
    : null;
  const keyPoint = typeof propsData.key_point === 'string' && propsData.key_point.trim()
    ? propsData.key_point.trim()
    : null;

  const latexSteps = useMemo<string[]>(() => {
    const raw = propsData.latex_steps;
    if (Array.isArray(raw)) {
      return raw.map((item) => String(item));
    }
    return [];
  }, [propsData.latex_steps]);

  const renderedSteps = useMemo(
    () => latexSteps.map((formula) => renderLatexHtml(formula)),
    [latexSteps]
  );

  // Révélation progressive fluide 60fps synchronisée sur la progression de la voix
  const effectiveProgress = isPlaying ? progress : Math.max(0.95, progress);
  const stepCount = Math.max(1, renderedSteps.length);
  const revealedCount = Math.max(
    1,
    Math.min(stepCount, Math.ceil((effectiveProgress + 0.08) * stepCount))
  );
  const activeStepIndex = Math.min(stepCount - 1, Math.floor(effectiveProgress * stepCount));
  const showKeyPoint = Boolean(keyPoint) && effectiveProgress >= 0.72;

  return (
    <div className="flex h-full w-full flex-col justify-between px-4 pb-16 pt-3 sm:px-6 sm:pb-[4.5rem] sm:pt-4">
      {/* En-tête de la scène : badge officiel + titre */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FFD700]/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#FFD700] ring-1 ring-[#FFD700]/40 sm:text-[11px]">
            <BookOpen className="h-3 w-3" />
            {badge}
          </span>
          <h3 className="truncate text-xs font-extrabold text-white sm:text-sm md:text-base">
            {title}
          </h3>
        </div>
        <span className="hidden rounded-md bg-white/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-gray-300 sm:inline-block">
          Étape {Math.min(revealedCount, stepCount)}/{stepCount}
        </span>
      </div>

      {/* Corps principal : Calculs LaTeX pas à pas + Figure Python haute précision */}
      <div
        className={`my-auto grid min-h-0 flex-1 items-center gap-3 py-2 ${
          figureUrl ? 'grid-cols-1 sm:grid-cols-12' : 'grid-cols-1'
        }`}
      >
        {/* Colonne gauche : Formules LaTeX animées */}
        <div
          className={`flex flex-col justify-center gap-2 overflow-hidden ${
            figureUrl ? 'sm:col-span-7' : 'mx-auto w-full max-w-2xl'
          }`}
        >
          {renderedSteps.map((html, idx) => {
            const isVisible = idx < revealedCount;
            const isCurrent = isPlaying && idx === activeStepIndex;
            return (
              <div
                key={idx}
                style={{
                  opacity: isVisible ? 1 : 0.14,
                  transform: isVisible ? 'translateY(0px) scale(1)' : 'translateY(8px) scale(0.985)',
                  transition: 'opacity 320ms ease-out, transform 320ms ease-out, border-color 220ms ease',
                }}
                className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 backdrop-blur-xs ${
                  isCurrent
                    ? 'border-[#FFD700] bg-[#FFD700]/12 shadow-[0_0_18px_rgba(255,215,0,0.18)]'
                    : isVisible
                    ? 'border-white/15 bg-white/[0.06]'
                    : 'border-white/5 bg-white/[0.02]'
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[10px] font-extrabold ${
                    isCurrent
                      ? 'bg-[#FFD700] text-[#111827]'
                      : isVisible
                      ? 'bg-white/15 text-white'
                      : 'bg-white/5 text-gray-500'
                  }`}
                >
                  {idx + 1}
                </span>
                <div
                  className="min-w-0 flex-1 overflow-x-auto text-xs text-white sm:text-[13px] md:text-sm [&_.katex]:text-white [&_.katex-display]:my-0"
                  dangerouslySetInnerHTML={{ __html: html }}
                />
              </div>
            );
          })}
        </div>

        {/* Colonne droite : Figure mathématique Python/Matplotlib */}
        {figureUrl && (
          <div
            className="hidden h-full max-h-[235px] flex-col items-center justify-center sm:col-span-5 sm:flex"
            style={{
              opacity: Math.min(1, effectiveProgress * 2.2 + 0.35),
              transform: `scale(${0.96 + Math.min(0.04, effectiveProgress * 0.04)})`,
              transition: 'opacity 350ms ease-out, transform 350ms ease-out',
            }}
          >
            <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-xl border border-white/15 bg-[#0B1120]/90 p-1.5 shadow-lg">
              <img
                src={figureUrl}
                alt={title}
                className="max-h-full max-w-full rounded-lg object-contain"
              />
            </div>
          </div>
        )}
      </div>

      {/* Point clé à retenir (apparaît en fin d'explication au-dessus des sous-titres) */}
      {keyPoint && (
        <div
          style={{
            opacity: showKeyPoint ? 1 : 0,
            transform: showKeyPoint ? 'translateY(0)' : 'translateY(6px)',
            transition: 'opacity 320ms ease-out, transform 320ms ease-out',
          }}
          className="flex items-center gap-2 rounded-xl border border-[#FFD700]/45 bg-[#FFD700]/12 px-3 py-1.5 text-[11px] font-semibold text-[#FEF08A] sm:text-xs"
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#FFD700]" />
          <span className="truncate">{keyPoint}</span>
        </div>
      )}
    </div>
  );
};

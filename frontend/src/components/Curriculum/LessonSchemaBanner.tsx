import React, { useMemo } from 'react';
import katex from 'katex';

interface LessonSchemaBannerProps {
  chapterId: string;
  lessonNumber: number;
  compact?: boolean;
}

interface BannerVisualSpec {
  latex: string;
  caption: string;
}

const LESSON_BANNERS: Record<string, BannerVisualSpec> = {
  L1: {
    latex: '\\Delta = b^2 - 4ac',
    caption: 'ax² + bx + c = 0',
  },
  L2: {
    latex: 'C_n^p = \\frac{n!}{p!(n-p)!}',
    caption: 'Dénombrement',
  },
  L3: {
    latex: '(g \\circ f)(x) = g(f(x))',
    caption: 'Fonctions & Bijection',
  },
  L4: {
    latex: '\\lim_{x \\to x_0} f(x) = f(x_0)',
    caption: 'Limites & Continuité',
  },
  L5: {
    latex: 'P(A) = \\frac{\\text{Card}(A)}{\\text{Card}(\\Omega)}',
    caption: 'Équiprobabilité',
  },
  L6: {
    latex: "y = f'(x_0)(x - x_0) + f(x_0)",
    caption: 'Dérivée & Tangente',
  },
  L7: {
    latex: '\\alpha\\overrightarrow{GA} + \\beta\\overrightarrow{GB} = \\vec{0}',
    caption: 'Barycentre',
  },
  L8: {
    latex: '\\lim_{x \\to +\\infty} f(x) = \\ell',
    caption: 'Asymptotes',
  },
  L9: {
    latex: "f'(x) = 0 \\Rightarrow \\text{Extremum}",
    caption: 'Étude de courbe',
  },
  L10: {
    latex: '\\cos^2\\theta + \\sin^2\\theta = 1',
    caption: 'Trigonométrie',
  },
  L11: {
    latex: '\\begin{cases} ax + by = c \\\\ a\'x + b\'y = c\' \\end{cases}',
    caption: 'Systèmes linéaires',
  },
  L12: {
    latex: 'u_{n+1} = q \\cdot u_n',
    caption: 'Suites numériques',
  },
  L13: {
    latex: '\\vec{u} \\perp \\vec{v} \\iff \\vec{u}\\cdot\\vec{v} = 0',
    caption: 'Espace 3D',
  },
  L15: {
    latex: '\\bar{x} = \\frac{1}{N}\\sum n_i x_i',
    caption: 'Statistique',
  },
};

/**
 * Bandeau supérieur doré style Kaggle contenant en blanc net une formule mathématique (KaTeX)
 * et un motif géométrique discret propres à chacune des 14 leçons de 1ère D.
 */
export const LessonSchemaBanner: React.FC<LessonSchemaBannerProps> = ({
  chapterId,
  lessonNumber,
  compact = false,
}) => {
  const spec = LESSON_BANNERS[chapterId] ?? LESSON_BANNERS.L1;

  const formulaHtml = useMemo(() => {
    try {
      return katex.renderToString(spec.latex, {
        throwOnError: false,
        displayMode: false,
        strict: 'ignore',
      });
    } catch {
      return spec.caption;
    }
  }, [spec]);

  return (
    <div
      className={`relative flex items-center justify-between overflow-hidden rounded-t-[18px] bg-gradient-to-br from-[#F59E0B] via-[#EAB308] to-[#D97706] px-5 ${
        compact ? 'h-24' : 'h-28'
      }`}
    >
      {/* Motif géométrique blanc subtil en arrière-plan lié au monde mathématique */}
      <svg
        aria-hidden="true"
        viewBox="0 0 240 110"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-20"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="1.6"
      >
        <path d="M-10 85 Q65 10 140 75 T260 25" strokeLinecap="round" />
        <circle cx="195" cy="24" r="34" strokeDasharray="4 4" />
        <line x1="0" y1="88" x2="240" y2="88" strokeOpacity="0.5" />
      </svg>

      {/* Formule mathématique blanche nette (KaTeX) */}
      <div className="relative z-10 min-w-0 pr-2">
        <div
          className="inline-block max-w-full overflow-hidden text-white drop-shadow-[0_1.5px_3px_rgba(17,24,39,0.38)] [&_.katex]:text-base [&_.katex]:font-bold [&_.katex]:text-white sm:[&_.katex]:text-lg"
          dangerouslySetInnerHTML={{ __html: formulaHtml }}
        />
        <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-white/90 drop-shadow-[0_1px_2px_rgba(17,24,39,0.28)]">
          {spec.caption}
        </p>
      </div>

      {/* Pilule numéro de leçon discrète en haut à droite */}
      <span className="relative z-10 shrink-0 rounded-full bg-[#111827]/90 px-3 py-1 text-[11px] font-extrabold text-[#FFD700] shadow-xs">
        Leçon {lessonNumber}
      </span>
    </div>
  );
};

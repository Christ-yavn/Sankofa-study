import React, { useMemo } from 'react';
import katex from 'katex';

interface MathTextProps {
  text: string;
  className?: string;
}

/**
 * Rend une chaîne française en détectant les notations mathématiques courantes
 * (C_n^p, A_n^p, C(n,p), A(n,p), P(A ∪ B), P(A ∩ B), n!, n^p, fractions simples) avec KaTeX.
 */
function formatInlineLatex(raw: string): Array<{ type: 'text' | 'math'; value: string }> {
  const tokenRegex =
    /(\$(?:[^$]+)\$|\b[CA]_\{\d+\}\^\{\d+\}|\b[CA]_\d+\^\d+|\b[CA]\(\s*\d+\s*,\s*\d+\s*\)|P\([^)]{1,14}\)|Card\([^)]{1,14}\)|\b\d+\^\d+|\b\d+!)/g;

  const segments: Array<{ type: 'text' | 'math'; value: string }> = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null = tokenRegex.exec(raw);

  while (match !== null) {
    if (match.index > lastIdx) {
      segments.push({ type: 'text', value: raw.slice(lastIdx, match.index) });
    }
    let expr = match[0];
    if (expr.startsWith('$') && expr.endsWith('$')) {
      expr = expr.slice(1, -1);
    } else {
      expr = expr
        .replace(/^C\(\s*(\d+)\s*,\s*(\d+)\s*\)$/, 'C_{$1}^{$2}')
        .replace(/^A\(\s*(\d+)\s*,\s*(\d+)\s*\)$/, 'A_{$1}^{$2}')
        .replace(/∪/g, '\\cup ')
        .replace(/∩/g, '\\cap ')
        .replace(/Ω/g, '\\Omega');
    }
    segments.push({ type: 'math', value: expr });
    lastIdx = tokenRegex.lastIndex;
    match = tokenRegex.exec(raw);
  }

  if (lastIdx < raw.length) {
    segments.push({ type: 'text', value: raw.slice(lastIdx) });
  }
  return segments;
}

export const MathText: React.FC<MathTextProps> = ({ text, className = '' }) => {
  const rendered = useMemo(() => {
    const parts = formatInlineLatex(text);
    return parts.map((part, idx) => {
      if (part.type === 'text') {
        return <React.Fragment key={idx}>{part.value}</React.Fragment>;
      }
      try {
        const html = katex.renderToString(part.value, {
          throwOnError: false,
          displayMode: false,
        });
        return (
          <span
            key={idx}
            className="inline-block align-baseline"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      } catch {
        return <span key={idx}>{part.value}</span>;
      }
    });
  }, [text]);

  return <span className={className}>{rendered}</span>;
};

/** Aperçu mathématique KaTeX dédié pour une expression saisie par l'élève. */
export const MathPreviewBox: React.FC<{ expression: string }> = ({ expression }) => {
  const html = useMemo(() => {
    const trimmed = expression.trim();
    if (!trimmed) return '';
    const latex = trimmed
      .replace(/C\(\s*(\d+)\s*,\s*(\d+)\s*\)/gi, 'C_{$1}^{$2}')
      .replace(/A\(\s*(\d+)\s*,\s*(\d+)\s*\)/gi, 'A_{$1}^{$2}')
      .replace(/(\d+)\s*\/\s*(\d+)/g, '\\frac{$1}{$2}')
      .replace(/\*/g, ' \\times ')
      .replace(/∪/g, '\\cup ')
      .replace(/∩/g, '\\cap ');
    try {
      return katex.renderToString(latex, { throwOnError: false, displayMode: false });
    } catch {
      return '';
    }
  }, [expression]);

  if (!html) return null;

  return (
    <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2 text-xs text-[#111827]">
      <span className="mr-2 font-semibold text-gray-500">Aperçu mathématique :</span>
      <span dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
};

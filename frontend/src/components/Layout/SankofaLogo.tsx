import React from 'react';

interface SankofaLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  tone?: 'light' | 'dark';
  showBadge?: boolean;
  showWordmark?: boolean;
}

const ICON_SIZES = {
  sm: 'h-9 w-9',
  md: 'h-11 w-11',
  lg: 'h-14 w-14',
  xl: 'h-16 w-16',
} as const;

/**
 * Emblème officiel Sankofa Study : oiseau Sankofa et livre ouvert doré,
 * mis en valeur sur fond blanc avec bordure Jaune solaire (#FFD700) et typographie Noir graphite (#111827).
 */
export const SankofaLogo: React.FC<SankofaLogoProps> = ({
  size = 'sm',
  tone = 'light',
  showBadge = false,
  showWordmark = true,
}) => {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span
        className={`${ICON_SIZES[size]} inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#FFD700]/80 bg-white p-0.5 shadow-xs`}
      >
        <img
          src="/sankofa-logo.png"
          alt="Logo Sankofa Study"
          className="h-full w-full object-contain"
        />
      </span>

      {showWordmark && (
        <span className="inline-flex items-center gap-2">
          <span
            className={`text-sm font-extrabold tracking-tight sm:text-base ${
              tone === 'light' ? 'text-white' : 'text-[#111827]'
            }`}
          >
            Sankofa Study
          </span>
          {showBadge && (
            <span className="rounded-full bg-[#FFD700] px-2.5 py-0.5 text-[11px] font-extrabold text-[#111827]">
              1ère D
            </span>
          )}
        </span>
      )}
    </span>
  );
};

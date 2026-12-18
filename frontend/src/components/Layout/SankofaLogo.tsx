import React from 'react';

interface SankofaLogoProps {
  size?: 'sm' | 'md' | 'lg';
  tone?: 'light' | 'dark';
  showBadge?: boolean;
  showWordmark?: boolean;
}

const ICON_SIZES = {
  sm: 'h-8 w-8',
  md: 'h-9 w-9',
  lg: 'h-11 w-11',
} as const;

/**
 * Logo vectoriel géométrique Sankofa Study :
 * oiseau Sankofa ailé au-dessus d'un livre ouvert et d'une étoile de savoir
 * en Jaune pur (#FFD700) dans un carré arrondi Noir graphite (#111827).
 */
export const SankofaLogo: React.FC<SankofaLogoProps> = ({
  size = 'sm',
  tone = 'light',
  showBadge = false,
  showWordmark = true,
}) => {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={`${ICON_SIZES[size]} shrink-0 rounded-xl shadow-xs`}
      >
        <rect
          x="1"
          y="1"
          width="62"
          height="62"
          rx="15"
          fill="#111827"
          stroke="#FFD700"
          strokeWidth="1.8"
        />
        {/* Cou et tête de l'oiseau Sankofa tourné vers l'étoile */}
        <path
          d="M21 36C15.5 31 15 21.5 21 15.5C25.2 11.4 31.8 11.8 34.8 16.5C36.1 18.6 36.2 21.3 35.1 23.8L33.5 26.5C32.7 24.4 31.9 22.8 30.6 22C28.8 20.8 26.2 21.5 25.1 23.6C23.8 26 24.5 29.8 27.6 32.2"
          fill="#FFD700"
        />
        {/* Œil de l'oiseau */}
        <ellipse cx="30.5" cy="17.2" rx="1.4" ry="1.9" transform="rotate(-18 30.5 17.2)" fill="#111827" />
        {/* Aile gauche stylisée */}
        <path
          d="M21.5 38.5C16.2 35.8 12.6 31.5 11.5 26.5C14.8 29.2 18.2 31 22.2 32C17.8 29.8 14.2 26.6 12.4 22.4C16.5 25.6 21.5 28.4 27 31.2L22 41.5C17.5 39.8 14.5 37.5 13 34.8C15.8 36.4 18.6 37.8 21.5 38.5Z"
          fill="#FFD700"
        />
        {/* Aile droite élancée */}
        <path
          d="M36 33.5C43.2 29.2 48.6 23.5 51.6 15.8C53.2 21.2 51.4 27 46.8 31.4C49.6 30.2 51.6 28.4 53 26C52.4 31.2 49.2 35.6 43.8 38.2C46.5 37.8 48.8 36.8 50.6 35.2C48.5 39.8 44.5 42.6 39.5 44L36 33.5Z"
          fill="#FFD700"
        />
        {/* Étoile du savoir (4 branches) */}
        <path
          d="M32 24.2L33.5 28.1L37.4 29.6L33.5 31.1L32 35L30.5 31.1L26.6 29.6L30.5 28.1L32 24.2Z"
          fill="#FFD700"
        />
        {/* Livre ouvert */}
        <path
          d="M32 49.5C28.8 46.8 23.8 45.6 18 46V34.2C23.5 34.4 28.6 36.2 32 39.5C35.4 36.2 40.5 34.4 46 34.2V46C40.2 45.6 35.2 46.8 32 49.5Z"
          fill="#111827"
          stroke="#FFD700"
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
        <path d="M32 39.5V49.5" stroke="#FFD700" strokeWidth="2.4" strokeLinecap="round" />
        <path
          d="M16 48.5C22.2 48.1 27.6 49.4 32 52.2C36.4 49.4 41.8 48.1 48 48.5"
          stroke="#FFD700"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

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

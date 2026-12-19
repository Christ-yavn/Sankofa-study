import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Camera,
  CheckCircle2,
  Compass,
  GraduationCap,
  Lock,
  LogIn,
  MessageCircleQuestion,
  Play,
  ShieldCheck,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { normalizeUserRole } from '../../api/client';
import type { AuthUser } from '../../types/curriculum';
import { SankofaLogo } from '../Layout/SankofaLogo';

interface LandingPageProps {
  currentUser?: AuthUser | null;
  onOpenStudent: () => void;
  onOpenAuth?: () => void;
  onOpenTeacher: () => void;
  onOpenAdmin: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  currentUser,
  onOpenStudent,
  onOpenAuth,
  onOpenTeacher,
  onOpenAdmin,
}) => {
  const [xSlider, setXSlider] = useState<number>(1.5);

  // Animations douces au défilement (IntersectionObserver)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const elements = document.querySelectorAll<HTMLElement>('.reveal-block');
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const isLoggedInStudent = Boolean(currentUser && normalizeUserRole(currentUser.role) === 'student');
  const isLoggedInTeacher = Boolean(currentUser && normalizeUserRole(currentUser.role) === 'teacher');

  const handleStudentEntry = () => {
    if (isLoggedInTeacher) {
      onOpenTeacher();
    } else if (currentUser || !onOpenAuth) {
      onOpenStudent();
    } else {
      onOpenAuth();
    }
  };

  // Calcul temps réel de la courbe de démonstration f(x) = 0.5x² - x - 1.5
  const fx = (0.5 * xSlider * xSlider - xSlider - 1.5).toFixed(2);
  const fPrime = (xSlider - 1).toFixed(2);
  const pointSvgX = 160 + xSlider * 36;
  const pointSvgY = 104 - (0.5 * xSlider * xSlider - xSlider - 1.5) * 18;

  const curvePoints: string[] = [];
  for (let i = -30; i <= 40; i += 2) {
    const xv = i / 10;
    const yv = 0.5 * xv * xv - xv - 1.5;
    const sx = 160 + xv * 36;
    const sy = 104 - yv * 18;
    if (sy > 12 && sy < 176) {
      curvePoints.push(`${sx.toFixed(1)},${sy.toFixed(1)}`);
    }
  }

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#111827]">
      {/* 1. Navbar vitrine épurée avec illumination au survol */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#111827]/95 text-white backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <a href="#top" className="inline-flex items-center transition hover:opacity-90">
            <SankofaLogo size="sm" tone="light" />
          </a>

          <nav aria-label="Navigation vitrine" className="hidden items-center gap-2 md:flex">
            <a
              href="#methode"
              className="sankofa-nav-pill px-4 py-2 text-sm font-semibold text-gray-200"
            >
              Méthode
            </a>
            <a
              href="#niveaux"
              className="sankofa-nav-pill px-4 py-2 text-sm font-semibold text-gray-200"
            >
              Parcours
            </a>
            <a
              href="#enseignants"
              className="sankofa-nav-pill px-4 py-2 text-sm font-semibold text-gray-200"
            >
              Enseignants
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            {!isLoggedInStudent && (
              <button
                type="button"
                onClick={onOpenTeacher}
                className="sankofa-nav-pill hidden border border-white/20 px-4 py-2 text-xs font-bold text-white sm:inline-flex sm:text-sm"
              >
                Espace Prof
              </button>
            )}
            <button
              type="button"
              onClick={handleStudentEntry}
              className="sankofa-glow-btn inline-flex items-center gap-1.5 bg-[#FFD700] px-4 py-2 text-xs font-extrabold text-[#111827] sm:px-5 sm:text-sm"
            >
              {currentUser ? (
                <>
                  <span>Mon Espace</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              ) : (
                <>
                  <LogIn className="h-4 w-4" />
                  <span>Se connecter</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* 2. Hero Section généraliste, calme et structurée (style Kaggle) */}
        <section className="border-b border-[#E2E8F0] bg-[#FFFFFF]">
          <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 py-14 sm:px-6 md:py-20 lg:grid-cols-12">
            {/* Colonne gauche */}
            <div className="space-y-6 lg:col-span-7 animate-fade-slide">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-1.5 text-xs font-bold text-[#111827] shadow-2xs">
                <span className="h-2 w-2 rounded-full bg-[#FFD700] ring-2 ring-[#111827]" />
                <span>Programme Officiel · Cours animés, PDF &amp; Tuteur Socratique</span>
              </div>

              <h1 className="text-3xl font-extrabold leading-[1.14] tracking-tight text-[#111827] sm:text-5xl">
                Maîtrisez les maths à votre rythme, étape par étape.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-[#4B5563] sm:text-lg">
                Des capsules animées fluides, le cours officiel en PDF, et un tuteur qui vous guide
                par des questions précises sans jamais souffler la réponse.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleStudentEntry}
                  className="sankofa-glow-btn inline-flex items-center gap-2 bg-[#FFD700] px-6 py-3.5 text-sm font-extrabold text-[#111827]"
                >
                  <BookOpen className="h-4 w-4" />
                  {currentUser ? 'Accéder à mes cours' : 'Commencer maintenant'}
                  <ArrowRight className="h-4 w-4" />
                </button>
                {!isLoggedInStudent && (
                  <button
                    type="button"
                    onClick={onOpenTeacher}
                    className="sankofa-glow-btn-dark inline-flex items-center gap-2 border-2 border-[#111827] bg-white px-6 py-3.5 text-sm font-bold text-[#111827] hover:bg-[#111827] hover:text-[#FFD700]"
                  >
                    <GraduationCap className="h-4 w-4" />
                    Espace Professeur
                  </button>
                )}
              </div>
            </div>

            {/* Colonne droite : Carte courbe interactive & aperçu tuteur */}
            <div className="lg:col-span-5 animate-fade-slide">
              <div className="kaggle-card overflow-hidden">
                <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                        Aperçu interactif
                      </p>
                      <p className="text-sm font-extrabold text-[#111827]">
                        Courbe &amp; nombre dérivé en direct
                      </p>
                    </div>
                    <span className="rounded-full bg-[#111827] px-2.5 py-1 text-[11px] font-extrabold text-[#FFD700]">
                      60 fps
                    </span>
                  </div>
                </div>

                <div className="p-5">
                  {/* Graphe SVG interactif */}
                  <div className="rounded-2xl bg-[#0F172A] p-3">
                    <svg
                      viewBox="0 0 320 185"
                      className="h-44 w-full"
                      role="img"
                      aria-label="Courbe interactive de fonction"
                    >
                      {/* Grille */}
                      <g stroke="#1E293B" strokeWidth="1">
                        <line x1="88" y1="12" x2="88" y2="174" />
                        <line x1="232" y1="12" x2="232" y2="174" />
                        <line x1="20" y1="68" x2="300" y2="68" />
                        <line x1="20" y1="140" x2="300" y2="140" />
                      </g>
                      {/* Axes */}
                      <line x1="20" y1="104" x2="300" y2="104" stroke="#475569" strokeWidth="1.4" />
                      <line x1="160" y1="12" x2="160" y2="174" stroke="#475569" strokeWidth="1.4" />
                      {/* Courbe */}
                      <polyline
                        points={curvePoints.join(' ')}
                        fill="none"
                        stroke="#FFD700"
                        strokeWidth="3.2"
                        strokeLinecap="round"
                      />
                      {/* Tangente au point mobile */}
                      <line
                        x1={pointSvgX - 48}
                        y1={pointSvgY + (xSlider - 1) * 48 * (18 / 36)}
                        x2={pointSvgX + 48}
                        y2={pointSvgY - (xSlider - 1) * 48 * (18 / 36)}
                        stroke="#38BDF8"
                        strokeWidth="2"
                        strokeDasharray="4 3"
                      />
                      <circle
                        cx={pointSvgX}
                        cy={pointSvgY}
                        r="5.5"
                        fill="#38BDF8"
                        stroke="#0F172A"
                        strokeWidth="2"
                      />
                    </svg>
                  </div>

                  {/* Curseur interactif */}
                  <div className="mt-4 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-bold text-[#374151]">
                      <span>Déplace x = {xSlider.toFixed(1)}</span>
                      <span className="text-[#111827]">
                        f(x) = {fx} · pente f&apos;(x) = {fPrime}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-1.5}
                      max={3.5}
                      step={0.1}
                      value={xSlider}
                      onChange={(e) => setXSlider(Number(e.target.value))}
                      aria-label="Déplacer le point sur la courbe"
                      className="sankofa-slider w-full cursor-pointer"
                    />
                  </div>

                  {/* Bulle socratique */}
                  <div className="mt-4 flex items-start gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#111827] text-[#FFD700]">
                      <Sparkles className="h-4 w-4" />
                    </div>
                    <p className="text-xs leading-relaxed text-[#374151]">
                      <strong className="text-[#111827]">Tuteur :</strong> Quand la pente bleue
                      devient horizontale (f&apos;(x) = 0), que remarques-tu sur le sommet de la
                      courbe ?
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Méthode en 3 cartes Kaggle encadrées avec bandeau doré */}
        <section id="methode" className="border-b border-[#E2E8F0] bg-[#F8FAFC] py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="reveal-block is-visible mb-10 max-w-2xl space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#6B7280]">
                Méthode
              </p>
              <h2 className="text-2xl font-extrabold tracking-tight text-[#111827] sm:text-3xl">
                Apprendre clairement, en 3 étapes
              </h2>
            </div>

            <div className="reveal-block is-visible grid grid-cols-1 gap-6 md:grid-cols-3">
              {/* Carte 1 style Kaggle */}
              <article className="kaggle-card flex flex-col overflow-hidden">
                <div className="kaggle-banner-gold flex h-28 items-center px-6">
                  <div className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-[#111827] bg-white shadow-sm">
                    <Play className="h-6 w-6 text-[#111827]" />
                  </div>
                </div>
                <div className="flex flex-1 flex-col justify-between p-6">
                  <div>
                    <h3 className="text-lg font-extrabold text-[#111827]">
                      Vidéos interactives &amp; Cours PDF
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">
                      Regarde une explication animée avec voix naturelle ou lis directement la fiche
                      officielle du cours en PDF.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleStudentEntry}
                    className="mt-6 inline-flex items-center justify-between text-sm font-bold text-[#111827] transition hover:text-[#B45309]"
                  >
                    <span>Explorer les cours</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </article>

              {/* Carte 2 style Kaggle */}
              <article className="kaggle-card flex flex-col overflow-hidden">
                <div className="kaggle-banner-gold flex h-28 items-center px-6">
                  <div className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-[#111827] bg-white shadow-sm">
                    <Camera className="h-6 w-6 text-[#111827]" />
                  </div>
                </div>
                <div className="flex flex-1 flex-col justify-between p-6">
                  <div>
                    <h3 className="text-lg font-extrabold text-[#111827]">
                      Cahier, voix ou clavier
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">
                      Prends ton brouillon en photo, dicte ton raisonnement ou écris ta réponse. Tu
                      valides toujours avant l&apos;envoi.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleStudentEntry}
                    className="mt-6 inline-flex items-center justify-between text-sm font-bold text-[#111827] transition hover:text-[#B45309]"
                  >
                    <span>Tester un exercice</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </article>

              {/* Carte 3 style Kaggle */}
              <article className="kaggle-card flex flex-col overflow-hidden">
                <div className="kaggle-banner-gold flex h-28 items-center px-6">
                  <div className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-[#111827] bg-white shadow-sm">
                    <MessageCircleQuestion className="h-6 w-6 text-[#111827]" />
                  </div>
                </div>
                <div className="flex flex-1 flex-col justify-between p-6">
                  <div>
                    <h3 className="text-lg font-extrabold text-[#111827]">
                      Tuteur socratique patient
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">
                      En cas d&apos;erreur, des indices ciblés t&apos;aident à trouver seul la bonne
                      méthode et à la retenir durablement.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleStudentEntry}
                    className="mt-6 inline-flex items-center justify-between text-sm font-bold text-[#111827] transition hover:text-[#B45309]"
                  >
                    <span>Démarrer</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* 4. Parcours disponibles (cartes Kaggle encadrées) */}
        <section id="niveaux" className="border-b border-[#E2E8F0] bg-[#FFFFFF] py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="reveal-block is-visible mb-10 max-w-2xl space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#6B7280]">
                Parcours d&apos;apprentissage
              </p>
              <h2 className="text-2xl font-extrabold tracking-tight text-[#111827] sm:text-3xl">
                Choisis ta classe
              </h2>
            </div>

            <div className="reveal-block is-visible grid grid-cols-1 gap-6 md:grid-cols-3">
              {/* Première D (Ouvert) */}
              <button
                type="button"
                onClick={handleStudentEntry}
                className="kaggle-card group flex flex-col overflow-hidden text-left"
              >
                <div className="kaggle-banner-gold flex h-24 items-center justify-between px-6">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#111827] bg-white">
                    <Trophy className="h-5 w-5 text-[#111827]" />
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#111827] px-3 py-1 text-[11px] font-extrabold text-[#FFD700]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Disponible
                  </span>
                </div>
                <div className="flex flex-1 flex-col justify-between p-6">
                  <div>
                    <h3 className="text-lg font-extrabold text-[#111827]">
                      Première D — Mathématiques
                    </h3>
                    <p className="mt-1.5 text-sm text-[#4B5563]">
                      14 leçons officielles complètes · Vidéos animées &amp; PDF.
                    </p>
                  </div>
                  <div className="mt-6 flex items-center justify-between text-sm font-extrabold text-[#111827]">
                    <span>Ouvrir le parcours</span>
                    <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
                  </div>
                </div>
              </button>

              {/* Terminale D */}
              <div
                aria-disabled="true"
                className="kaggle-card flex cursor-not-allowed flex-col overflow-hidden opacity-75"
              >
                <div className="flex h-24 items-center justify-between bg-[#F1F5F9] px-6">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#94A3B8] bg-white">
                    <GraduationCap className="h-5 w-5 text-[#64748B]" />
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-bold text-[#64748B]">
                    <Lock className="h-3 w-3" />
                    Bientôt
                  </span>
                </div>
                <div className="flex flex-1 flex-col justify-between p-6">
                  <div>
                    <h3 className="text-lg font-extrabold text-[#374151]">
                      Terminale D — Mathématiques
                    </h3>
                    <p className="mt-1.5 text-sm text-[#6B7280]">
                      Préparation Baccalauréat série D · Fonctions, Complexes &amp; Probabilités.
                    </p>
                  </div>
                  <span className="mt-6 text-xs font-bold text-[#9CA3AF]">Ouverture prochaine</span>
                </div>
              </div>

              {/* Troisième */}
              <div
                aria-disabled="true"
                className="kaggle-card flex cursor-not-allowed flex-col overflow-hidden opacity-75"
              >
                <div className="flex h-24 items-center justify-between bg-[#F1F5F9] px-6">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#94A3B8] bg-white">
                    <Compass className="h-5 w-5 text-[#64748B]" />
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-bold text-[#64748B]">
                    <Lock className="h-3 w-3" />
                    Bientôt
                  </span>
                </div>
                <div className="flex flex-1 flex-col justify-between p-6">
                  <div>
                    <h3 className="text-lg font-extrabold text-[#374151]">
                      Troisième — Maths &amp; Physique
                    </h3>
                    <p className="mt-1.5 text-sm text-[#6B7280]">
                      Préparation BEPC · Calcul littéral, géométrie et physique appliquée.
                    </p>
                  </div>
                  <span className="mt-6 text-xs font-bold text-[#9CA3AF]">Ouverture prochaine</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 5. Section Enseignants sobre */}
        <section id="enseignants" className="bg-[#F8FAFC] py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="reveal-block is-visible kaggle-card flex flex-col justify-between gap-6 p-7 sm:p-10 lg:flex-row lg:items-center">
              <div className="max-w-2xl space-y-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#6B7280]">
                  Pour les enseignants
                </p>
                <h2 className="text-2xl font-extrabold tracking-tight text-[#111827] sm:text-3xl">
                  Suivez vos classes et adaptez vos fiches en un clic
                </h2>
                <p className="text-sm leading-relaxed text-[#4B5563]">
                  Visualisez les points de blocage de vos élèves, ajustez les explications du cours
                  et exportez des fiches d&apos;exercices prêtes à imprimer.
                </p>
              </div>
              {!isLoggedInStudent && (
                <button
                  type="button"
                  onClick={onOpenTeacher}
                  className="sankofa-glow-btn-dark inline-flex shrink-0 items-center justify-center gap-2 bg-[#111827] px-6 py-3.5 text-sm font-extrabold text-[#FFD700]"
                >
                  <GraduationCap className="h-4 w-4" />
                  Ouvrir l&apos;Espace Professeur
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* 6. Footer propre (#111827) */}
      <footer className="border-t border-white/10 bg-[#111827] text-white">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <div className="flex flex-col justify-between gap-8 md:flex-row md:items-center">
            <div className="space-y-3">
              <SankofaLogo size="sm" tone="light" showBadge />
              <p className="inline-flex items-center gap-2 text-xs font-semibold text-gray-300">
                <ShieldCheck className="h-4 w-4 text-[#FFD700]" />
                Fonctionne hors-ligne · Conçu pour les élèves et les enseignants
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-semibold text-gray-300">
              <a href="#methode" className="sankofa-nav-pill px-3 py-1.5">
                Méthode
              </a>
              <a href="#niveaux" className="sankofa-nav-pill px-3 py-1.5">
                Parcours
              </a>
              <button
                type="button"
                onClick={handleStudentEntry}
                className="sankofa-nav-pill px-3 py-1.5"
              >
                Espace Élève
              </button>
              {!isLoggedInStudent && (
                <button
                  type="button"
                  onClick={onOpenTeacher}
                  className="sankofa-nav-pill px-3 py-1.5"
                >
                  Espace Professeur
                </button>
              )}
              <button
                type="button"
                onClick={onOpenAdmin}
                className="px-3 py-1.5 text-gray-400 underline-offset-4 transition hover:text-white hover:underline"
              >
                Administration
              </button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

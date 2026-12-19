import React, { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Clock, FileText, Play, Search } from 'lucide-react';
import type { StudentProgressRecord } from '../../db/sankofaDb';
import type { AuthUser, Chapter } from '../../types/curriculum';
import { SankofaLogo } from '../Layout/SankofaLogo';
import { LessonSchemaBanner } from './LessonSchemaBanner';

interface StudentDashboardProps {
  user: AuthUser | null;
  chapters: Chapter[];
  progressMap: Record<string, StudentProgressRecord>;
  onOpenLesson: (chapter: Chapter, step?: 'video' | 'pdf') => void;
}

export const StudentDashboard: React.FC<StudentDashboardProps> = ({
  user,
  chapters,
  progressMap,
  onOpenLesson,
}) => {
  const [search, setSearch] = useState('');

  const stats = useMemo(() => {
    const allNodes = chapters.flatMap((c) => c.nodes);
    const doneNodes = allNodes.filter((nid) => {
      const p = progressMap[nid];
      return Boolean(
        p?.videoCompleted || p?.thermometerPassed || p?.tdCompleted || p?.protegeConsolidated
      );
    }).length;
    const pct = allNodes.length > 0 ? Math.round((doneNodes / allNodes.length) * 100) : 0;
    return { totalChapters: chapters.length, doneNodes, totalNodes: allNodes.length, pct };
  }, [chapters, progressMap]);

  const filteredChapters = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return chapters;
    return chapters.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        `lecon ${c.lesson_number}`.includes(q) ||
        `leçon ${c.lesson_number}`.includes(q)
    );
  }, [chapters, search]);

  return (
    <div className="space-y-6 animate-fade-slide">
      {/* Bandeau d'accueil personnalisé style Kaggle */}
      <section className="kaggle-card p-6 sm:p-7">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="flex items-start gap-4">
            <div className="hidden sm:block pt-0.5">
              <SankofaLogo size="lg" tone="dark" showWordmark={false} />
            </div>
            <div className="space-y-2">
              <span className="inline-flex items-center gap-2 rounded-full bg-[#111827] px-3 py-1 text-[11px] font-extrabold text-[#FFD700]">
                {user?.classe || '1ère D'} · Programme Officiel Mathématiques
              </span>
              <h1 className="text-2xl font-extrabold tracking-tight text-[#111827] sm:text-3xl">
                Bonjour, {user?.display_name || 'Kouadio Christ'}
              </h1>
              <p className="max-w-2xl text-sm text-[#4B5563]">
                Choisis une leçon pour lancer sa vidéo interactive, consulter le cours officiel en PDF
                ou t&apos;entraîner avec le tuteur socratique.
              </p>
            </div>
          </div>

          {/* Progression compacte */}
          <div className="flex shrink-0 items-center gap-4 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-5 py-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                Ta progression
              </p>
              <p className="mt-0.5 text-2xl font-extrabold text-[#111827]">{stats.pct}%</p>
              <p className="text-xs font-semibold text-[#4B5563]">
                {stats.doneNodes} / {stats.totalNodes} modules complétés
              </p>
            </div>
            <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-full border-4 border-[#FFD700] bg-[#111827] leading-tight text-[#FFD700]">
              <span className="text-base font-extrabold">{stats.totalChapters}</span>
              <span className="text-[10px] font-bold">leçons</span>
            </div>
          </div>
        </div>

        {/* Barre de recherche discrète */}
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher une leçon (ex : Dérivation, Probabilité, Suites...)"
              className="w-full rounded-full border border-[#E2E8F0] bg-[#F8FAFC] py-2.5 pl-10 pr-4 text-xs font-semibold text-[#111827] placeholder-[#9CA3AF] transition focus:border-[#111827] focus:bg-white focus:outline-none"
            />
          </div>
          <p className="text-xs font-semibold text-[#6B7280]">
            {filteredChapters.length} leçon{filteredChapters.length > 1 ? 's' : ''} prête
            {filteredChapters.length > 1 ? 's' : ''} · Vidéo 60 fps + Cours PDF
          </p>
        </div>
      </section>

      {/* Grille des 14 leçons en cartes encadrées Kaggle */}
      <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {filteredChapters.map((chapter) => {
          const completedInChapter = chapter.nodes.filter((nid) => {
            const p = progressMap[nid];
            return Boolean(
              p?.videoCompleted || p?.thermometerPassed || p?.tdCompleted || p?.protegeConsolidated
            );
          }).length;
          const allDone =
            chapter.nodes.length > 0 && completedInChapter === chapter.nodes.length;

          return (
            <article key={chapter.id} className="kaggle-card flex flex-col overflow-hidden">
              <LessonSchemaBanner
                chapterId={chapter.id}
                lessonNumber={chapter.lesson_number}
              />

              <div className="flex flex-1 flex-col justify-between p-5">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#6B7280]">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {chapter.duration_hours} h · {chapter.nodes.length} module
                      {chapter.nodes.length > 1 ? 's' : ''}
                    </span>
                    {allDone && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#16A34A]/15 px-2 py-0.5 text-[#15803D]">
                        <CheckCircle2 className="h-3 w-3" />
                        Validé
                      </span>
                    )}
                  </div>

                  <h2 className="text-base font-extrabold leading-snug text-[#111827]">
                    {chapter.title}
                  </h2>

                  <p className="line-clamp-2 text-xs leading-relaxed text-[#4B5563]">
                    {chapter.course_pdf?.subtitle || chapter.competence_apc}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between gap-2 border-t border-[#F1F5F9] pt-4">
                  <button
                    type="button"
                    onClick={() => onOpenLesson(chapter, 'video')}
                    className="sankofa-glow-btn inline-flex items-center gap-1.5 rounded-full bg-[#111827] px-3.5 py-2 text-xs font-extrabold text-[#FFD700]"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Commencer
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenLesson(chapter, 'pdf')}
                    className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-bold text-[#374151] transition hover:border-[#111827] hover:bg-white hover:text-[#111827]"
                    title="Lire le cours officiel en PDF"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Cours PDF
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
};

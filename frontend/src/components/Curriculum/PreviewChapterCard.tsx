import React from 'react';
import { ArrowRight, BookMarked, Clock, ShieldCheck } from 'lucide-react';
import type { Chapter } from '../../types/curriculum';

interface PreviewChapterCardProps {
  chapter: Chapter;
  onJumpToActive: (chapterId: string) => void;
}

export const PreviewChapterCard: React.FC<PreviewChapterCardProps> = ({
  chapter,
  onJumpToActive,
}) => {
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#111827] px-3 py-1 text-xs font-extrabold text-[#FFD700]">
            Leçon {chapter.lesson_number} · Programme Officiel 1ère D
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#F3F4F6] px-3 py-1 text-xs font-semibold text-[#374151]">
            <Clock className="h-3.5 w-3.5" />
            Durée officielle : {chapter.duration_hours} heures
          </span>
        </div>

        <h1 className="text-2xl font-extrabold tracking-tight text-[#111827]">
          {chapter.title}
        </h1>

        <div className="mt-5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4">
          <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#374151]">
            <BookMarked className="h-4 w-4 text-[#111827]" />
            Compétence officielle (APC)
          </div>
          <p className="text-sm leading-relaxed text-[#111827]">{chapter.competence_apc}</p>
        </div>

        <div className="mt-4 flex items-center gap-2 text-xs text-gray-600">
          <ShieldCheck className="h-4 w-4 text-[#16A34A]" />
          <span>Source officielle : {chapter.source_officielle}</span>
        </div>

        <div className="mt-6 rounded-xl border border-[#FFD700] bg-[#FFD700]/15 p-4 text-sm text-[#111827]">
          <p className="font-bold">Module interactif prévu dans le déploiement complet.</p>
          <p className="mt-1 text-xs leading-relaxed text-[#374151]">
            Pour cette édition de démonstration, les leçons interactives complètes (vidéos animées,
            questions flash et exercices guidés) sont disponibles sur <strong>Dénombrement</strong>{' '}
            et <strong>Probabilité</strong>.
          </p>
        </div>

        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onJumpToActive('L2')}
            className="inline-flex items-center gap-2 rounded-xl bg-[#FFD700] px-4 py-2.5 text-xs font-extrabold text-[#111827] shadow-sm transition hover:bg-[#FACC15]"
          >
            Ouvrir Leçon 2 : Dénombrement
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onJumpToActive('L5')}
            className="inline-flex items-center gap-2 rounded-xl border border-[#111827] bg-white px-4 py-2.5 text-xs font-extrabold text-[#111827] transition hover:bg-[#F9FAFB]"
          >
            Ouvrir Leçon 5 : Probabilité
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

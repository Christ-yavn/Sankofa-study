import React, { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  FileText,
  Printer,
  Sparkles,
} from 'lucide-react';
import {
  downloadLessonPdf,
  getOfficialPdfStaticUrl,
} from '../../api/client';
import type { Chapter } from '../../types/curriculum';

interface LessonPdfViewerProps {
  chapter: Chapter;
  onGoToVideo: () => void;
  onGoToTd: () => void;
}

export const LessonPdfViewer: React.FC<LessonPdfViewerProps> = ({
  chapter,
  onGoToVideo,
  onGoToTd,
}) => {
  const [downloading, setDownloading] = useState(false);
  const [downloadNote, setDownloadNote] = useState<string | null>(null);
  const [showSummary, setShowSummary] = useState(false);
  const pdf = chapter.course_pdf;

  const officialPdfUrl = getOfficialPdfStaticUrl(chapter);
  const downloadFilename =
    chapter.official_pdf_file || `MonEcole_1ereD_Lecon_${chapter.lesson_number}.pdf`;

  const handleDownloadPdf = async () => {
    setDownloading(true);
    setDownloadNote(null);
    const ok = await downloadLessonPdf(
      chapter.id,
      downloadFilename,
      chapter.official_pdf_file
    );
    setDownloading(false);
    if (!ok) {
      setDownloadNote("Ouverture directe du fichier officiel pour enregistrement.");
      window.open(officialPdfUrl, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div className="space-y-5 animate-fade-slide">
      {/* En-tête fiche officielle + boutons d'action PDF */}
      <div className="kaggle-card p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFD700]/30 px-3 py-1 text-[11px] font-extrabold text-[#111827]">
              <FileText className="h-3.5 w-3.5" />
              Cours Officiel PDF · Mon École à la Maison (Côte d&apos;Ivoire)
            </span>
            <h2 className="text-lg font-extrabold text-[#111827] sm:text-xl">
              Leçon {chapter.lesson_number} : {chapter.title}
            </h2>
            <p className="text-xs text-[#4B5563]">
              Document officiel intégral MENA / DPFC · Volume horaire : {chapter.duration_hours} h
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={officialPdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="sankofa-glow-btn-dark inline-flex items-center gap-1.5 rounded-full border border-[#111827] bg-white px-4 py-2 text-xs font-extrabold text-[#111827]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Ouvrir en plein écran
            </a>
            <button
              type="button"
              onClick={() => void handleDownloadPdf()}
              disabled={downloading}
              className="sankofa-glow-btn inline-flex items-center gap-1.5 rounded-full bg-[#FFD700] px-4 py-2 text-xs font-extrabold text-[#111827] disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              {downloading ? 'Téléchargement...' : 'Télécharger le PDF'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2 text-xs font-bold text-[#374151] transition hover:bg-[#F3F4F6]"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimer
            </button>
          </div>
        </div>

        {downloadNote && (
          <p className="mt-3 rounded-xl bg-[#FFFBEB] px-3.5 py-2 text-xs font-semibold text-[#92400E]">
            {downloadNote}
          </p>
        )}
      </div>

      {/* Lecteur intégré du vrai PDF officiel Mon École à la Maison */}
      <div className="kaggle-card overflow-hidden p-0">
        <div className="flex items-center justify-between border-b border-[#E5E7EB] bg-[#F9FAFB] px-4 py-2.5 text-xs">
          <span className="truncate font-bold text-[#111827]">
            {downloadFilename}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onGoToVideo}
              className="rounded-full bg-[#111827] px-3 py-1 text-[11px] font-extrabold text-[#FFD700] transition hover:bg-black"
            >
              Cours animé
            </button>
            <button
              type="button"
              onClick={onGoToTd}
              className="rounded-full bg-[#FFD700] px-3 py-1 text-[11px] font-extrabold text-[#111827] transition hover:bg-[#FACC15]"
            >
              Exercices
            </button>
          </div>
        </div>

        <div className="relative h-[680px] w-full bg-[#374151] sm:h-[780px]">
          <iframe
            key={officialPdfUrl}
            src={`${officialPdfUrl}#toolbar=1&navpanes=0`}
            title={`Cours officiel PDF — Leçon ${chapter.lesson_number} : ${chapter.title}`}
            className="h-full w-full border-0"
          />
        </div>
      </div>

      {/* Synthèse rapide pliable (pour réviser les formules sans surcharger la lecture du PDF) */}
      {pdf && (
        <div className="kaggle-card overflow-hidden">
          <button
            type="button"
            onClick={() => setShowSummary((s) => !s)}
            className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-[#F9FAFB]"
          >
            <span className="flex items-center gap-2 text-sm font-extrabold text-[#111827]">
              <BookOpen className="h-4 w-4 text-[#D97706]" />
              Fiche de synthèse rapide (formules clés &amp; piège à éviter)
            </span>
            {showSummary ? (
              <ChevronUp className="h-4 w-4 text-gray-500" />
            ) : (
              <ChevronDown className="h-4 w-4 text-gray-500" />
            )}
          </button>

          {showSummary && (
            <div className="grid grid-cols-1 gap-5 border-t border-[#E5E7EB] p-5 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-7">
                {pdf.definitions && pdf.definitions.length > 0 && (
                  <ul className="space-y-2">
                    {pdf.definitions.map((def, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 text-sm text-[#111827]"
                      >
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
                        <span>{def}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {pdf.worked_example && (
                  <div className="rounded-xl border border-[#FFD700]/70 bg-[#FFFBEB]/70 p-4 text-sm leading-relaxed text-[#111827]">
                    <p className="mb-1 flex items-center gap-1.5 text-xs font-extrabold uppercase text-[#92400E]">
                      <Sparkles className="h-3.5 w-3.5" />
                      Exemple rédigé
                    </p>
                    {pdf.worked_example}
                  </div>
                )}
              </div>

              <div className="space-y-4 lg:col-span-5">
                {pdf.formulas && pdf.formulas.length > 0 && (
                  <ul className="space-y-2">
                    {pdf.formulas.map((f, idx) => (
                      <li
                        key={idx}
                        className="rounded-xl bg-[#111827] px-3.5 py-2.5 font-mono text-xs font-bold text-[#FFD700]"
                      >
                        {f}
                      </li>
                    ))}
                  </ul>
                )}
                {pdf.key_trap && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-[#78350F]">
                    <p className="mb-1 flex items-center gap-1 font-extrabold text-[#B45309]">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Piège fréquent à éviter
                    </p>
                    {pdf.key_trap}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

import React, { useState } from 'react';
import {
  ArrowRight,
  Award,
  BookCheck,
  CheckCircle2,
  Download,
  MessageSquare,
  Printer,
  Sparkles,
} from 'lucide-react';
import { downloadStudentMemoPdf } from '../../api/client';
import type { StudentMemoRecord, StudentProgressRecord } from '../../db/sankofaDb';
import type { CausalNode, StudentContestationRecord } from '../../types/curriculum';
import { MathText } from './MathText';

interface StudentSummaryViewProps {
  nodes: CausalNode[];
  progressMap: Record<string, StudentProgressRecord>;
  memos: StudentMemoRecord[];
  contestations?: StudentContestationRecord[];
  currentNodeId: string;
  nextNode: CausalNode | null;
  onSelectNode: (chapterId: string, nodeId: string) => void;
  onGoNextNode: () => void;
}

function getNodeStatus(prog?: StudentProgressRecord): {
  label: 'À découvrir' | 'En cours' | 'Maîtrisé';
  percent: number;
  badgeClass: string;
} {
  if (!prog) {
    return {
      label: 'À découvrir',
      percent: 0,
      badgeClass: 'bg-[#F3F4F6] text-gray-600',
    };
  }
  const score =
    (prog.videoCompleted ? 30 : 0) +
    (prog.thermometerPassed ? 30 : 0) +
    (prog.tdCompleted ? 25 : 0) +
    (prog.protegeConsolidated ? 15 : 0);

  if (score >= 85 || (prog.tdCompleted && prog.thermometerPassed)) {
    return {
      label: 'Maîtrisé',
      percent: 100,
      badgeClass: 'bg-[#16A34A]/15 text-[#16A34A]',
    };
  }
  if (score > 0) {
    return {
      label: 'En cours',
      percent: Math.max(25, score),
      badgeClass: 'bg-[#FFD700]/35 text-[#111827]',
    };
  }
  return {
    label: 'À découvrir',
    percent: 0,
    badgeClass: 'bg-[#F3F4F6] text-gray-600',
  };
}

export const StudentSummaryView: React.FC<StudentSummaryViewProps> = ({
  nodes,
  progressMap,
  memos,
  contestations = [],
  currentNodeId,
  nextNode,
  onSelectNode,
  onGoNextNode,
}) => {
  const [downloading, setDownloading] = useState<boolean>(false);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);

  const l2Nodes = nodes.filter((n) => n.chapter_id === 'L2');
  const l5Nodes = nodes.filter((n) => n.chapter_id === 'L5');
  const answeredContestations = contestations.filter((c) => Boolean(c.teacher_reply_fr));

  const handleDownloadPdf = async () => {
    setDownloading(true);
    setPdfNotice(null);
    const ok = await downloadStudentMemoPdf();
    setDownloading(false);
    if (!ok) {
      setPdfNotice(
        'Mode hors-ligne actif : ouverture de la fiche imprimable prête à enregistrer en PDF.'
      );
      if (typeof window !== 'undefined' && typeof window.print === 'function') {
        window.print();
      }
    }
  };

  const renderGroup = (title: string, items: CausalNode[]) => (
    <div className="space-y-2.5">
      <h3 className="text-xs font-extrabold uppercase tracking-wider text-gray-500">{title}</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {items.map((node) => {
          const st = getNodeStatus(progressMap[node.id]);
          const isCurrent = node.id === currentNodeId;
          return (
            <button
              key={node.id}
              type="button"
              onClick={() => onSelectNode(node.chapter_id, node.id)}
              className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition ${
                isCurrent
                  ? 'border-[#111827] bg-[#F9FAFB] shadow-xs'
                  : 'border-[#E5E7EB] bg-white hover:border-[#111827]'
              }`}
            >
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${st.badgeClass}`}>
                    {st.label}
                  </span>
                  {st.label === 'Maîtrisé' && (
                    <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
                  )}
                </div>
                <p className="text-sm font-bold text-[#111827]">{node.short_label}</p>
              </div>

              <div className="mt-3">
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#F3F4F6]">
                  <div
                    className="h-full rounded-full bg-[#FFD700] transition-all duration-300"
                    style={{ width: `${st.percent}%` }}
                  />
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* En-tête Bilan + Actions principales */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFD700] text-[#111827]">
              <Award className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-gray-500">
                Mon Parcours 1ère D
              </p>
              <h2 className="text-xl font-extrabold text-[#111827]">
                Bilan &amp; Mémo d&apos;erreurs évitées
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={downloading}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-2 rounded-xl border border-[#111827] bg-white px-4 py-2.5 text-xs font-extrabold text-[#111827] transition hover:bg-[#F9FAFB] disabled:opacity-50"
            >
              {downloading ? <Printer className="h-4 w-4" /> : <Download className="h-4 w-4" />}
              <span>Télécharger mon Mémo (PDF)</span>
            </button>

            {nextNode && (
              <button
                type="button"
                onClick={onGoNextNode}
                className="inline-flex items-center gap-2 rounded-xl bg-[#FFD700] px-4 py-2.5 text-xs font-extrabold text-[#111827] shadow-sm transition hover:bg-[#FACC15]"
              >
                <span>Passer à la sous-section suivante</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {pdfNotice && (
          <p className="mt-3 rounded-xl border border-[#FFD700] bg-[#FFD700]/15 px-3 py-2 text-xs text-[#111827]">
            {pdfNotice}
          </p>
        )}

        <div className="mt-6 space-y-5">
          {renderGroup('Leçon 2 — Dénombrement', l2Nodes)}
          {renderGroup('Leçon 5 — Probabilité', l5Nodes)}
        </div>
      </section>

      {/* Réponses du professeur aux signalements de l'élève */}
      {answeredContestations.length > 0 && (
        <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-3 flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#111827] text-[#FFD700]">
              <MessageSquare className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#111827]">
                Messages de ton professeur
              </h3>
              <p className="text-xs text-gray-500">
                Retours suite à tes demandes de réévaluation
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {answeredContestations.map((c) => (
              <div
                key={c.id}
                className="rounded-xl border border-[#FFD700]/60 bg-[#FFD700]/10 p-3.5 text-xs"
              >
                <p className="font-bold text-[#4B5563]">Ta demande : « {c.reason_fr} »</p>
                <p className="mt-1.5 font-extrabold text-[#111827]">
                  Réponse du professeur : {c.teacher_reply_fr}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Mon Mémo d'erreurs évitées */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-4 flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#111827] text-[#FFD700]">
            <BookCheck className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-[#111827]">
              Mon Mémo d&apos;erreurs évitées
            </h3>
            <p className="text-xs text-gray-500">
              Les pièges que tu as surmontés et expliqués avec tes propres mots
            </p>
          </div>
        </div>

        {memos.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-[#F9FAFB] p-5 text-center text-xs leading-relaxed text-[#374151]">
            <Sparkles className="mx-auto mb-2 h-5 w-5 text-[#111827]" />
            <p className="font-bold text-[#111827]">Ton mémo personnel est prêt à se remplir !</p>
            <p className="mt-1">
              Termine un exercice dans l&apos;Atelier TD puis relève le Défi du Professeur pour
              enregistrer automatiquement le piège évité ici.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {memos.map((memo) => (
              <article
                key={memo.id}
                className="rounded-2xl border border-[#E5E7EB] border-l-4 border-l-[#FFD700] bg-[#F9FAFB] p-4"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h4 className="text-xs font-extrabold text-[#111827]">{memo.exerciseTitle}</h4>
                  <span className="shrink-0 rounded-full bg-[#111827] px-2.5 py-0.5 text-[10px] font-bold text-[#FFD700]">
                    {memo.badge}
                  </span>
                </div>
                <p className="text-[11px] font-semibold text-gray-500">Piège déjoué :</p>
                <p className="mt-0.5 text-xs text-[#374151]">
                  <MathText text={memo.trapAvoidedFr} />
                </p>
                <p className="mt-2.5 text-[11px] font-semibold text-gray-500">
                  Ton explication retenue :
                </p>
                <p className="mt-0.5 rounded-lg bg-white p-2.5 text-xs font-medium text-[#111827]">
                  <MathText text={memo.studentExplanationFr} />
                </p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

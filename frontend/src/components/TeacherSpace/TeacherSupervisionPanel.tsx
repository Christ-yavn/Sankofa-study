import React, { useEffect, useState } from 'react';
import { Ban, CheckCircle2, Edit3, Save, ShieldCheck, X } from 'lucide-react';
import { submitTeacherOverrideResilient } from '../../api/teacherAdminClient';
import type { CurriculumData } from '../../types/curriculum';

interface TeacherSupervisionPanelProps {
  curriculum: CurriculumData;
  onCurriculumUpdated?: () => void;
}

type OverrideStatus = 'VALIDATED_BY_TEACHER' | 'EDITED_BY_TEACHER' | 'INVALIDATED_BY_TEACHER';

const STATUS_LABELS: Record<OverrideStatus, string> = {
  VALIDATED_BY_TEACHER: 'Validé par le prof',
  EDITED_BY_TEACHER: 'Modifié par le prof',
  INVALIDATED_BY_TEACHER: 'Bloqué par le prof',
};

interface SupervisedItem {
  entityId: string;
  kind: 'Capsule Vidéo' | 'Exercice TD';
  title: string;
  currentText: string;
  teacherNote: string;
  status: OverrideStatus;
}

function resolveStatus(raw?: string, isBlocked?: boolean): OverrideStatus {
  if (isBlocked || raw === 'INVALIDATED_BY_TEACHER') return 'INVALIDATED_BY_TEACHER';
  if (raw === 'EDITED_BY_TEACHER') return 'EDITED_BY_TEACHER';
  return 'VALIDATED_BY_TEACHER';
}

function buildItemsFromCurriculum(curriculum: CurriculumData): SupervisedItem[] {
  return [
    ...Object.values(curriculum.motion_capsules).map((cap) => ({
      entityId: `CAPSULE_${cap.node_id}`,
      kind: 'Capsule Vidéo' as const,
      title: `${cap.node_id} — ${cap.title}`,
      currentText: cap.intro_tutor_3lines.join(' '),
      teacherNote: cap.teacher_note ?? '',
      status: resolveStatus(cap.validation_status, cap.is_blocked_by_teacher),
    })),
    ...curriculum.exercises.map((ex) => ({
      entityId: ex.id,
      kind: 'Exercice TD' as const,
      title: `${ex.id} — ${ex.title}`,
      currentText: ex.statement_fr,
      teacherNote: ex.teacher_note ?? '',
      status: resolveStatus(ex.validation_status, ex.is_blocked_by_teacher),
    })),
  ];
}

export const TeacherSupervisionPanel: React.FC<TeacherSupervisionPanelProps> = ({
  curriculum,
  onCurriculumUpdated,
}) => {
  const [items, setItems] = useState<SupervisedItem[]>(() => buildItemsFromCurriculum(curriculum));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState<string>('');
  const [draftNote, setDraftNote] = useState<string>('');
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    setItems(buildItemsFromCurriculum(curriculum));
  }, [curriculum]);

  const applyAction = async (
    entityId: string,
    action: 'VALIDATE' | 'EDIT' | 'INVALIDATE',
    newContent: string,
    noteText = ''
  ) => {
    const nextStatus: OverrideStatus =
      action === 'VALIDATE'
        ? 'VALIDATED_BY_TEACHER'
        : action === 'EDIT'
        ? 'EDITED_BY_TEACHER'
        : 'INVALIDATED_BY_TEACHER';

    const cleanNote = noteText.trim() || `Décision professeur (${action})`;

    const res = await submitTeacherOverrideResilient(entityId, action, newContent, cleanNote);

    setItems((prev) =>
      prev.map((it) =>
        it.entityId === entityId
          ? { ...it, currentText: newContent, teacherNote: cleanNote, status: nextStatus }
          : it
      )
    );
    setEditingId(null);
    setFeedback(
      res.offline
        ? `Décision enregistrée localement (priorité TEACHER en attente de synchro CRDT) pour ${entityId}.`
        : `Décision enregistrée en SQLite (priorité TEACHER) pour ${entityId} — visible immédiatement côté Élève.`
    );
    onCurriculumUpdated?.();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#111827] text-[#FFD700]">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-[#111827]">
              Supervision Humaine des Contenus (Priorité Professeur)
            </h2>
            <p className="text-xs text-gray-500">
              Toute validation, édition ou blocage professeur s&apos;applique immédiatement dans
              l&apos;Espace Élève et dans le tuteur socratique.
            </p>
          </div>
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl border border-[#16A34A]/40 bg-[#16A34A]/10 px-4 py-2.5 text-xs font-semibold text-[#16A34A]">
          {feedback}
        </div>
      )}

      <div className="space-y-3">
        {items.map((item) => {
          const isEditing = editingId === item.entityId;
          const badgeClass =
            item.status === 'VALIDATED_BY_TEACHER'
              ? 'bg-[#16A34A]/15 text-[#16A34A]'
              : item.status === 'EDITED_BY_TEACHER'
              ? 'bg-[#FFD700]/40 text-[#111827]'
              : 'bg-[#EA580C]/15 text-[#EA580C]';

          return (
            <article
              key={item.entityId}
              className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="mr-2 rounded-md bg-[#F3F4F6] px-2 py-0.5 text-[10px] font-bold text-[#374151]">
                    {item.kind}
                  </span>
                  <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${badgeClass}`}>
                    {STATUS_LABELS[item.status]}
                  </span>
                  <h3 className="mt-1.5 text-sm font-extrabold text-[#111827]">{item.title}</h3>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => void applyAction(item.entityId, 'VALIDATE', item.currentText)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#16A34A]/40 bg-[#16A34A]/10 px-2.5 py-1.5 text-[11px] font-bold text-[#16A34A] hover:bg-[#16A34A]/20"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Valider
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(item.entityId);
                      setDraftText(item.currentText);
                      setDraftNote(
                        item.teacherNote.startsWith('Décision professeur') ? '' : item.teacherNote
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-1.5 text-[11px] font-bold text-[#111827] hover:bg-gray-100"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Modifier
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void applyAction(
                        item.entityId,
                        'INVALIDATE',
                        item.currentText,
                        'Ce contenu est en cours de révision par votre professeur.'
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-[#EA580C]/40 bg-[#EA580C]/10 px-2.5 py-1.5 text-[11px] font-bold text-[#EA580C] hover:bg-[#EA580C]/20"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    Bloquer
                  </button>
                </div>
              </div>

              {isEditing ? (
                <div className="mt-3 space-y-2">
                  <textarea
                    rows={3}
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    className="w-full rounded-xl border border-[#111827] bg-[#F9FAFB] p-2.5 text-xs text-[#111827] focus:bg-white focus:outline-none"
                  />
                  <input
                    type="text"
                    value={draftNote}
                    onChange={(e) => setDraftNote(e.target.value)}
                    placeholder="Consigne optionnelle transmise au tuteur socratique (ex: Insister sur le tirage simultané)..."
                    className="w-full rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2 text-xs text-[#111827] focus:border-[#111827] focus:bg-white focus:outline-none"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] px-3 py-1.5 text-xs font-bold text-[#374151]"
                    >
                      <X className="h-3.5 w-3.5" />
                      Annuler
                    </button>
                    <button
                      type="button"
                      onClick={() => void applyAction(item.entityId, 'EDIT', draftText, draftNote)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#FFD700] px-3 py-1.5 text-xs font-extrabold text-[#111827]"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Enregistrer (TEACHER)
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-2 space-y-1">
                  <p className="text-xs leading-relaxed text-[#374151]">{item.currentText}</p>
                  {item.teacherNote && !item.teacherNote.startsWith('Décision professeur') && (
                    <p className="text-[11px] font-semibold text-[#111827]">
                      Consigne professeur : {item.teacherNote}
                    </p>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
};

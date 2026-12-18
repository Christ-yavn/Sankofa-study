import React, { useEffect, useState } from 'react';
import { BookOpen, Lock, PlayCircle, Sparkles } from 'lucide-react';
import { submitAttemptResilient } from '../../api/client';
import type {
  AdaptiveSuggestion,
  ChatTurn,
  Exercise,
  PendingTranscription,
} from '../../types/curriculum';
import { MathText } from './MathText';
import { MultimodalInputBar } from './MultimodalInputBar';
import { ProtegeChallengeCard } from './ProtegeChallengeCard';
import { SocraticChatThread } from './SocraticChatThread';
import { ValidationSasCard } from './ValidationSasCard';

interface ExerciseSessionState {
  messages: ChatTurn[];
  hintLevel: number;
  consecutiveFailures: number;
  solved: boolean;
  lastErrorSummary: string | null;
  suggestion: AdaptiveSuggestion | null;
}

interface PracticeWorkshopProps {
  lessonTitle: string;
  sectionLabel: string;
  exercises: Exercise[];
  sourceOfficielle: string;
  sessionsByExercise: Record<string, ExerciseSessionState>;
  onUpdateSession: (exerciseId: string, next: ExerciseSessionState) => void;
  onExerciseSolved: (nodeId: string) => void;
  onProtegeConsolidated: (nodeId: string) => void;
  onBackToVideo: (targetNodeId?: string, useWay2?: boolean) => void;
  onGoToSummary: () => void;
}

const EMPTY_SESSION: ExerciseSessionState = {
  messages: [],
  hintLevel: 1,
  consecutiveFailures: 0,
  solved: false,
  lastErrorSummary: null,
  suggestion: null,
};

export type { ExerciseSessionState };

export const PracticeWorkshop: React.FC<PracticeWorkshopProps> = ({
  lessonTitle,
  sectionLabel,
  exercises,
  sourceOfficielle,
  sessionsByExercise,
  onUpdateSession,
  onExerciseSolved,
  onProtegeConsolidated,
  onBackToVideo,
  onGoToSummary,
}) => {
  const [selectedExId, setSelectedExId] = useState<string>(exercises[0]?.id ?? '');
  const [pendingSas, setPendingSas] = useState<PendingTranscription | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (!exercises.some((ex) => ex.id === selectedExId)) {
      setSelectedExId(exercises[0]?.id ?? '');
      setPendingSas(null);
    }
  }, [exercises, selectedExId]);

  const activeExercise = exercises.find((ex) => ex.id === selectedExId) ?? exercises[0];

  if (!activeExercise) {
    return (
      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 text-center text-sm text-[#374151]">
        Aucun exercice associé à cette sous-section pour le moment.
      </div>
    );
  }

  const session = sessionsByExercise[activeExercise.id] ?? EMPTY_SESSION;
  const isBlocked = Boolean(activeExercise.is_blocked_by_teacher);
  const isEditedByTeacher =
    Boolean(activeExercise.teacher_edited) ||
    activeExercise.validation_status === 'EDITED_BY_TEACHER';

  const sendValidatedAnswer = async (answerText: string) => {
    const clean = answerText.trim();
    if (!clean || submitting || isBlocked) return;

    const studentTurn: ChatTurn = {
      id: `s_${Date.now()}`,
      role: 'student',
      text: clean,
      timestamp: Date.now(),
    };

    const withStudent: ExerciseSessionState = {
      ...session,
      messages: [...session.messages, studentTurn],
    };
    onUpdateSession(activeExercise.id, withStudent);
    setPendingSas(null);
    setSubmitting(true);

    const evaluation = await submitAttemptResilient(
      activeExercise,
      clean,
      session.hintLevel,
      session.consecutiveFailures
    );
    setSubmitting(false);

    const tutorTurn: ChatTurn = {
      id: `t_${Date.now() + 1}`,
      role: 'tutor',
      text: evaluation.tutor_reply,
      cheatShield: evaluation.cheat_attempt,
      isSuccess: evaluation.is_correct,
      timestamp: Date.now(),
    };

    const nextFailures = evaluation.is_correct
      ? 0
      : evaluation.cheat_attempt
      ? session.consecutiveFailures
      : session.consecutiveFailures + 1;

    const nextHintLevel = evaluation.is_correct
      ? 1
      : evaluation.cheat_attempt
      ? session.hintLevel
      : Math.min(3, session.hintLevel + 1);

    const updated: ExerciseSessionState = {
      messages: [...withStudent.messages, tutorTurn],
      hintLevel: nextHintLevel,
      consecutiveFailures: nextFailures,
      solved: session.solved || evaluation.is_correct,
      lastErrorSummary: evaluation.error_summary_fr ?? session.lastErrorSummary,
      suggestion: evaluation.recommendation,
    };

    onUpdateSession(activeExercise.id, updated);

    if (evaluation.is_correct) {
      onExerciseSolved(activeExercise.node_id);
    }
  };

  return (
    <div className="space-y-4">
      {/* Sélecteur en pilules si la sous-section comporte 2 exercices */}
      {exercises.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          {exercises.map((ex, idx) => {
            const isSelected = ex.id === activeExercise.id;
            const isSolved = Boolean(sessionsByExercise[ex.id]?.solved);
            return (
              <button
                key={ex.id}
                type="button"
                onClick={() => {
                  setSelectedExId(ex.id);
                  setPendingSas(null);
                }}
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-extrabold transition ${
                  isSelected
                    ? 'border-[#111827] bg-[#FFD700] text-[#111827] shadow-xs'
                    : 'border-[#E5E7EB] bg-white text-[#374151] hover:border-[#111827]'
                }`}
              >
                <span>Exercice {idx + 1}</span>
                {isSolved && (
                  <span className="h-2 w-2 rounded-full bg-[#16A34A]" aria-label="Réussi" />
                )}
              </button>
            );
          })}
        </div>
      )}

      {isBlocked ? (
        <div className="rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-8 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#111827] text-[#FFD700]">
            <Lock className="h-6 w-6" />
          </div>
          <h2 className="text-base font-extrabold text-[#111827]">
            Ce contenu est en cours de révision par votre professeur
          </h2>
          <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[#4B5563]">
            {activeExercise.block_reason ||
              'Ton professeur met à jour cet exercice. Tu pourras y revenir dès sa réactivation.'}
          </p>
          <button
            type="button"
            onClick={() => onBackToVideo(activeExercise.node_id, false)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#FFD700] px-4 py-2 text-xs font-extrabold text-[#111827]"
          >
            <PlayCircle className="h-4 w-4" />
            Revenir à la vidéo du cours
          </button>
        </div>
      ) : (
        /* Disposition 2 colonnes PC / empilement fluide Mobile */
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Colonne gauche : Énoncé + Saisie Multimodale + SAS de validation */}
          <div className="space-y-4 lg:col-span-6">
            {/* Carte Énoncé */}
            <article className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-sm">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F3F4F6] px-3 py-1 text-[11px] font-bold text-[#374151]">
                    <BookOpen className="h-3.5 w-3.5 text-[#111827]" />
                    Programme 1ère D — Mon École à la Maison
                  </span>
                  {isEditedByTeacher && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#FFD700]/35 px-2.5 py-1 text-[11px] font-extrabold text-[#111827]">
                      <Sparkles className="h-3 w-3" />
                      Mis à jour par votre professeur
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onBackToVideo(activeExercise.node_id, false)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-1.5 text-xs font-bold text-[#111827] transition hover:border-[#111827] hover:bg-gray-100"
                >
                  <PlayCircle className="h-3.5 w-3.5" />
                  Revoir la vidéo
                </button>
              </div>

              <h2 className="text-base font-extrabold text-[#111827] sm:text-lg">
                {activeExercise.title}
              </h2>
              <p className="mt-1 text-[11px] font-medium text-gray-500">
                {lessonTitle} · {sectionLabel}
              </p>

              <div className="mt-4 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4 text-sm leading-relaxed text-[#111827]">
                <MathText text={activeExercise.statement_fr} />
              </div>

              {activeExercise.teacher_note &&
                !activeExercise.teacher_note.startsWith('Décision professeur') && (
                  <p className="mt-3 rounded-xl border border-[#FFD700]/60 bg-[#FFD700]/15 px-3.5 py-2 text-xs font-semibold text-[#111827]">
                    Note de votre professeur : {activeExercise.teacher_note}
                  </p>
                )}
            </article>

            {/* SAS de Validation Élève (prioritaire dès qu'une sortie voix/photo arrive) */}
            {pendingSas && (
              <ValidationSasCard
                pending={pendingSas}
                submitting={submitting}
                onConfirm={sendValidatedAnswer}
                onCancel={() => setPendingSas(null)}
              />
            )}

            {/* Saisie Multimodale 3-en-1 */}
            <MultimodalInputBar
              exerciseId={activeExercise.id}
              chapterContext={`${lessonTitle} ${sectionLabel}`}
              disabled={submitting}
              onSubmitKeyboard={sendValidatedAnswer}
              onTranscriptionReady={(pending) => setPendingSas(pending)}
            />
          </div>

          {/* Colonne droite : Fil de Dialogue Socratique + Défi Effet Protégé */}
          <div className="space-y-4 lg:col-span-6">
            <SocraticChatThread
              messages={session.messages}
              isThinking={submitting}
              suggestion={session.suggestion}
              sourceOfficielle={sourceOfficielle}
              onReviewVideo={(targetNodeId, useWay2) => onBackToVideo(targetNodeId, useWay2)}
            />

            {session.solved && (
              <ProtegeChallengeCard
                exercise={activeExercise}
                lastErrorSummary={session.lastErrorSummary}
                onConsolidated={() => onProtegeConsolidated(activeExercise.node_id)}
                onGoToSummary={onGoToSummary}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useState } from 'react';
import { ArrowRight, Award, CheckCircle2, Mic, Send, Users } from 'lucide-react';
import { submitProtegeResilient } from '../../api/client';
import type { Exercise, ProtegeEvaluation } from '../../types/curriculum';
import { MathText } from './MathText';

interface ProtegeChallengeCardProps {
  exercise: Exercise;
  lastErrorSummary: string | null;
  onConsolidated: () => void;
  onGoToSummary: () => void;
}

type BrowserSpeechRecognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
};

export const ProtegeChallengeCard: React.FC<ProtegeChallengeCardProps> = ({
  exercise,
  lastErrorSummary,
  onConsolidated,
  onGoToSummary,
}) => {
  const [answer, setAnswer] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [listening, setListening] = useState<boolean>(false);
  const [result, setResult] = useState<ProtegeEvaluation | null>(null);

  const handleDictate = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = 'fr-FR';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    setListening(true);
    rec.onresult = (ev) => {
      const spoken = ev.results?.[0]?.[0]?.transcript?.trim() || '';
      if (spoken) setAnswer((prev) => (prev ? `${prev} ${spoken}` : spoken));
      setListening(false);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    try {
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = answer.trim();
    if (!clean || submitting) return;
    setSubmitting(true);
    const evalRes = await submitProtegeResilient(
      exercise,
      clean,
      lastErrorSummary || exercise.protege_challenge.classmate_claim_fr
    );
    setSubmitting(false);
    setResult(evalRes);
    if (evalRes.passed) {
      onConsolidated();
    }
  };

  return (
    <div className="space-y-3">
      {/* Bandeau vert sobre de réussite de l'exercice */}
      <div className="flex items-center gap-2.5 rounded-2xl border border-[#16A34A]/35 bg-[#16A34A]/10 px-4 py-3 text-xs font-bold text-[#16A34A]">
        <CheckCircle2 className="h-5 w-5 shrink-0" />
        <span>Bravo ! Exercice réussi. Passe maintenant au défi final pour ancrer la notion.</span>
      </div>

      {/* Carte Défi du Professeur (Effet Protégé) */}
      <section className="overflow-hidden rounded-2xl border-2 border-[#111827] bg-white shadow-md">
        <div className="flex items-center justify-between gap-2 bg-[#FFD700] px-4 py-3 text-[#111827]">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 shrink-0" />
            <h3 className="text-xs font-black uppercase tracking-wide sm:text-sm">
              Défi du Professeur — Explique à un camarade
            </h3>
          </div>
          {result?.passed && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#111827] px-2.5 py-0.5 text-[10px] font-extrabold text-[#FFD700]">
              <Award className="h-3 w-3" />
              {result.badge_awarded || 'Notion consolidée'}
            </span>
          )}
        </div>

        <div className="space-y-3 p-4">
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 text-xs leading-relaxed text-[#111827] sm:text-sm">
            <MathText text={exercise.protege_challenge.classmate_claim_fr} />
          </div>

          {!result?.passed && (
            <form onSubmit={handleSubmit} className="space-y-2.5">
              <textarea
                rows={3}
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder="Écris ta réponse en une phrase simple pour corriger ton camarade..."
                className="w-full rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3 text-xs text-[#111827] placeholder:text-gray-400 focus:border-[#111827] focus:bg-white focus:outline-none sm:text-sm"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleDictate}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    listening
                      ? 'border-[#EA580C] bg-[#EA580C] text-white'
                      : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#111827] hover:bg-gray-100'
                  }`}
                >
                  <Mic className="h-3.5 w-3.5" />
                  <span>{listening ? 'Écoute...' : 'Dicter en français'}</span>
                </button>

                <button
                  type="submit"
                  disabled={!answer.trim() || submitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFD700] px-4 py-2 text-xs font-extrabold text-[#111827] shadow-sm transition hover:bg-[#FACC15] disabled:opacity-45"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{submitting ? 'Validation...' : 'Valider mon explication'}</span>
                </button>
              </div>
            </form>
          )}

          {result && (
            <div
              className={`rounded-xl border p-3.5 text-xs leading-relaxed ${
                result.passed
                  ? 'border-[#16A34A]/40 bg-[#16A34A]/5 text-[#111827]'
                  : 'border-[#EA580C]/40 bg-[#EA580C]/5 text-[#111827]'
              }`}
            >
              <p className={`font-bold ${result.passed ? 'text-[#16A34A]' : 'text-[#EA580C]'}`}>
                {result.passed ? 'Notion consolidée !' : 'Précise encore un peu ton argument :'}
              </p>
              <p className="mt-1 text-[#374151]">{result.feedback_fr}</p>

              {result.passed && (
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={onGoToSummary}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#FFD700] px-4 py-2.5 text-xs font-extrabold text-[#111827] shadow-sm transition hover:bg-[#FACC15]"
                  >
                    Voir mon Bilan
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  HelpCircle,
  PlayCircle,
  ShieldAlert,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { fetchTtsAudioBlob, submitContestationResilient } from '../../api/client';
import type { AdaptiveSuggestion, ChatTurn } from '../../types/curriculum';
import { MathText } from './MathText';

interface SocraticChatThreadProps {
  messages: ChatTurn[];
  isThinking: boolean;
  suggestion: AdaptiveSuggestion | null;
  sourceOfficielle: string;
  onReviewVideo: (targetNodeId: string, useWay2: boolean) => void;
}

export const SocraticChatThread: React.FC<SocraticChatThreadProps> = ({
  messages,
  isThinking,
  suggestion,
  sourceOfficielle,
  onReviewVideo,
}) => {
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [contestReason, setContestReason] = useState<string>('');
  const [contestSentMessage, setContestSentMessage] = useState<string | null>(null);
  const [sendingContest, setSendingContest] = useState<boolean>(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  const handleSpeak = async (turn: ChatTurn) => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    if (speakingId === turn.id) {
      setSpeakingId(null);
      return;
    }

    setSpeakingId(turn.id);
    const wav = await fetchTtsAudioBlob(turn.text);
    if (wav) {
      const url = URL.createObjectURL(wav);
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => {
        setSpeakingId(null);
        URL.revokeObjectURL(url);
      };
      audio.play().catch(() => setSpeakingId(null));
      return;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const utter = new SpeechSynthesisUtterance(turn.text);
      utter.lang = 'fr-FR';
      utter.onend = () => setSpeakingId(null);
      utter.onerror = () => setSpeakingId(null);
      window.speechSynthesis.speak(utter);
    } else {
      setSpeakingId(null);
    }
  };

  const handleSubmitContest = async () => {
    if (!suggestion) return;
    setSendingContest(true);
    const res = await submitContestationResilient(suggestion.target_node_id, contestReason);
    setSendingContest(false);
    setContestSentMessage(res.messageFr);
    setContestReason('');
  };

  const showRemediationCard =
    suggestion &&
    (suggestion.action === 'remediate_way_2' || suggestion.action === 'review_spaced');

  return (
    <section className="flex flex-col rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] shadow-sm">
      {/* En-tête sobre du tuteur */}
      <div className="flex items-center justify-between border-b border-[#E5E7EB] bg-white px-4 py-3 rounded-t-2xl">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#111827] text-[#FFD700]">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-[#111827]">Tuteur Sankofa</h3>
            <p className="text-[11px] text-gray-500">Accompagnement pas à pas</p>
          </div>
        </div>
      </div>

      {/* Fil de discussion */}
      <div className="max-h-[420px] space-y-3 overflow-y-auto p-4">
        {messages.length === 0 && (
          <div className="rounded-xl border border-[#E5E7EB] border-l-4 border-l-[#FFD700] bg-white p-3.5 text-xs leading-relaxed text-[#374151]">
            <p className="font-bold text-[#111827]">Prêt(e) à démarrer ?</p>
            <p className="mt-1">
              Propose ta réponse ou le début de ta démarche à gauche (clavier, voix ou photo de ton
              cahier). Je t&apos;aide à trouver la solution étape par étape.
            </p>
          </div>
        )}

        {messages.map((turn) => {
          if (turn.role === 'student') {
            return (
              <div key={turn.id} className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-[#111827] px-4 py-2.5 text-sm text-white shadow-sm">
                  <MathText text={turn.text} />
                </div>
              </div>
            );
          }

          return (
            <div key={turn.id} className="flex justify-start">
              <div className="max-w-[92%] rounded-2xl rounded-bl-sm border border-[#E5E7EB] border-l-4 border-l-[#FFD700] bg-white px-4 py-3 text-sm leading-relaxed text-[#111827] shadow-xs">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {turn.cheatShield && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#FFD700] px-2.5 py-0.5 text-[10px] font-extrabold text-[#111827]">
                        <ShieldAlert className="h-3 w-3" />
                        Mode réflexion guidée
                      </span>
                    )}
                    {turn.isSuccess && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#16A34A]/15 px-2.5 py-0.5 text-[10px] font-extrabold text-[#16A34A]">
                        <CheckCircle2 className="h-3 w-3" />
                        Réponse validée
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSpeak(turn)}
                    aria-label="Écouter la réponse du tuteur"
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                      speakingId === turn.id
                        ? 'bg-[#FFD700] text-[#111827]'
                        : 'bg-[#F3F4F6] text-[#374151] hover:bg-gray-200'
                    }`}
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>{speakingId === turn.id ? 'Lecture...' : 'Écouter'}</span>
                  </button>
                </div>

                <div className="text-xs leading-relaxed text-[#111827] sm:text-sm">
                  <MathText text={turn.text} />
                </div>
              </div>
            </div>
          );
        })}

        {isThinking && (
          <div className="flex justify-start">
            <div className="rounded-2xl border border-[#E5E7EB] bg-white px-4 py-2.5 text-xs font-semibold text-gray-500">
              Le tuteur analyse ta démarche...
            </div>
          </div>
        )}
      </div>

      {/* Suggestion adaptative douce + lien Pourquoi cette suggestion ? */}
      {showRemediationCard && suggestion && (
        <div className="border-t border-[#E5E7EB] bg-white p-3.5 rounded-b-2xl">
          <div className="rounded-xl border border-[#FFD700] bg-[#FFD700]/15 p-3">
            <div className="flex items-start gap-2">
              <Compass className="mt-0.5 h-4 w-4 shrink-0 text-[#111827]" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-[#111827]">Coup de pouce conseillé</p>
                <p className="mt-0.5 text-xs leading-relaxed text-[#374151]">
                  {suggestion.reason_simple_fr}
                </p>

                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onReviewVideo(
                        suggestion.target_node_id,
                        suggestion.action === 'remediate_way_2'
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFD700] px-3 py-1.5 text-xs font-extrabold text-[#111827] shadow-xs transition hover:bg-[#FACC15]"
                  >
                    <PlayCircle className="h-3.5 w-3.5" />
                    {suggestion.action === 'remediate_way_2'
                      ? 'Voir un autre exemple'
                      : 'Revoir le cours en 45 s'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setContestSentMessage(null);
                      setModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#374151] underline underline-offset-2 hover:text-[#111827]"
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                    Pourquoi cette suggestion ?
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modale transparente d'explication + contestation élève */}
      {modalOpen && suggestion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xl">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h4 className="text-sm font-extrabold text-[#111827]">
                Pourquoi cette suggestion ?
              </h4>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Fermer la fenêtre"
                className="rounded-lg p-1 text-gray-500 hover:bg-gray-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs leading-relaxed text-[#374151]">
              <p>{suggestion.reason_simple_fr}</p>
              <p className="rounded-xl bg-[#F9FAFB] p-3 text-[#111827]">
                Cette recommandation s&apos;appuie uniquement sur tes derniers essais dans cet
                exercice et suit la progression officielle <strong>{sourceOfficielle}</strong>. Tu
                restes toujours libre de continuer l&apos;exercice ou de revoir l&apos;exemple.
              </p>
            </div>

            {contestSentMessage ? (
              <div className="mt-4 rounded-xl border border-[#16A34A]/40 bg-[#16A34A]/10 p-3 text-xs font-semibold text-[#16A34A]">
                {contestSentMessage}
              </div>
            ) : (
              <div className="mt-4 space-y-2.5 border-t border-[#E5E7EB] pt-3">
                <label className="block text-xs font-semibold text-[#111827]">
                  Tu n&apos;es pas d&apos;accord avec cette suggestion ? (facultatif)
                  <textarea
                    rows={2}
                    value={contestReason}
                    onChange={(e) => setContestReason(e.target.value)}
                    placeholder="Explique brièvement pourquoi (ex : j'ai juste fait une faute de frappe)..."
                    className="mt-1.5 w-full rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-2.5 text-xs text-[#111827] focus:border-[#111827] focus:bg-white focus:outline-none"
                  />
                </label>

                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="rounded-xl border border-[#E5E7EB] px-3 py-2 text-xs font-bold text-[#374151] hover:bg-gray-50"
                  >
                    Fermer
                  </button>
                  <button
                    type="button"
                    disabled={sendingContest}
                    onClick={handleSubmitContest}
                    className="rounded-xl bg-[#111827] px-3.5 py-2 text-xs font-bold text-[#FFD700] hover:bg-black disabled:opacity-50"
                  >
                    {sendingContest ? 'Envoi...' : "Je ne suis pas d'accord (signaler)"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};

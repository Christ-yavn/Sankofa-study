import React, { useEffect, useState } from 'react';
import { Camera, CheckCircle2, Mic, RotateCcw } from 'lucide-react';
import type { PendingTranscription } from '../../types/curriculum';
import { MathPreviewBox } from './MathText';

/**
 * Règle stricte du SAS : aucune transcription vocale ou photo ne doit être envoyée
 * automatiquement au tuteur sans confirmation explicite de l'élève.
 */
export const SAS_REQUIRES_EXPLICIT_CONFIRMATION = true;

export function createPendingTranscription(
  source: 'voice' | 'photo',
  recognizedText: string,
  imagePreviewUrl?: string
): PendingTranscription {
  return {
    source,
    recognizedText: recognizedText.trim(),
    imagePreviewUrl,
  };
}

interface ValidationSasCardProps {
  pending: PendingTranscription;
  submitting: boolean;
  onConfirm: (validatedText: string) => void;
  onCancel: () => void;
}

export const ValidationSasCard: React.FC<ValidationSasCardProps> = ({
  pending,
  submitting,
  onConfirm,
  onCancel,
}) => {
  const [editedText, setEditedText] = useState<string>(pending.recognizedText);

  useEffect(() => {
    setEditedText(pending.recognizedText);
  }, [pending.recognizedText, pending.source, pending.imagePreviewUrl]);

  const handleConfirm = () => {
    const clean = editedText.trim();
    if (!clean || submitting) return;
    onConfirm(clean);
  };

  return (
    <section
      aria-label="Vérification avant envoi"
      className="rounded-2xl border-2 border-[#FFD700] bg-white p-4 shadow-md"
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFD700] text-[#111827]">
            {pending.source === 'photo' ? (
              <Camera className="h-4 w-4" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-[#111827]">
              Vérifie ce que j&apos;ai compris avant d&apos;envoyer
            </h3>
            <p className="text-[11px] text-gray-500">
              {pending.source === 'photo'
                ? 'Texte lu sur la photo de ton cahier — corrige si besoin'
                : 'Texte transcrit depuis ta note vocale — corrige si besoin'}
            </p>
          </div>
        </div>

        {pending.source === 'photo' && pending.imagePreviewUrl && (
          <img
            src={pending.imagePreviewUrl}
            alt="Aperçu de ta copie"
            className="h-14 w-14 shrink-0 rounded-xl border border-[#E5E7EB] object-cover"
          />
        )}
      </div>

      <label className="block">
        <span className="sr-only">Texte reconnu modifiable</span>
        <textarea
          rows={3}
          value={editedText}
          onChange={(e) => setEditedText(e.target.value)}
          placeholder="Corrige ou complète ta réponse ici..."
          className="w-full rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3 text-sm font-medium text-[#111827] focus:border-[#111827] focus:bg-white focus:outline-none"
        />
      </label>

      <div className="mt-2.5">
        <MathPreviewBox expression={editedText} />
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={submitting}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-bold text-[#374151] transition hover:bg-[#F9FAFB] disabled:opacity-50"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Recommencer
        </button>
        <button
          type="button"
          onClick={handleConfirm}
          disabled={!editedText.trim() || submitting}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFD700] px-4 py-2 text-xs font-extrabold text-[#111827] shadow-sm transition hover:bg-[#FACC15] disabled:opacity-50"
        >
          <CheckCircle2 className="h-4 w-4" />
          Confirmer et analyser
        </button>
      </div>
    </section>
  );
};

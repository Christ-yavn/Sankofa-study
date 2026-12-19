import React, { useEffect, useRef, useState } from 'react';
import { Camera, Loader2, Mic, Send, Square } from 'lucide-react';
import { recognizePhotoResilient, transcribeAudioResilient } from '../../api/client';
import type { PendingTranscription } from '../../types/curriculum';
import { createPendingTranscription } from './ValidationSasCard';

interface MultimodalInputBarProps {
  exerciseId: string;
  chapterContext: string;
  disabled: boolean;
  onSubmitKeyboard: (text: string) => void;
  onTranscriptionReady: (pending: PendingTranscription) => void;
}

const MATH_KEYS = ['C(n,p)', 'A(n,p)', '!', '^', '/', '1 - '] as const;

type BrowserSpeechRecognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};


/** Compresse une photo smartphone (max 1024px JPEG) pour accélérer l'OCR Kaggle (3x plus rapide). */
async function compressImageForOcr(file: File): Promise<Blob> {
  if (typeof document === 'undefined' || !file.type.startsWith('image/')) return file;
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxDim = 1024;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob((blob) => resolve(blob || file), 'image/jpeg', 0.82);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

export const MultimodalInputBar: React.FC<MultimodalInputBarProps> = ({
  exerciseId,
  chapterContext,
  disabled,
  onSubmitKeyboard,
  onTranscriptionReady,
}) => {
  const [text, setText] = useState<string>('');
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingSec, setRecordingSec] = useState<number>(0);
  const [busyMode, setBusyMode] = useState<'voice' | 'photo' | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [photoThumb, setPhotoThumb] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    setStatusNotice(null);
    setPhotoThumb(null);
  }, [exerciseId]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, []);

  const insertMathKey = (token: string) => {
    setText((prev) => `${prev}${token}`);
    inputRef.current?.focus();
  };

  const handleKeyboardSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean || disabled) return;
    onSubmitKeyboard(clean);
    setText('');
    setStatusNotice(null);
  };

  const runBrowserSpeechFallback = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const RecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!RecognitionCtor) {
      setStatusNotice(
        'Reconnaissance vocale indisponible hors-ligne sur ce navigateur. Saisis ta réponse au clavier ci-dessous.'
      );
      setBusyMode(null);
      return;
    }

    const recognition = new RecognitionCtor();
    recognition.lang = 'fr-FR';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (ev) => {
      const spoken = ev.results?.[0]?.[0]?.transcript?.trim() || '';
      setBusyMode(null);
      if (spoken) {
        onTranscriptionReady(createPendingTranscription('voice', spoken));
      } else {
        setStatusNotice('Aucun mot détecté. Réessaie ou utilise le clavier.');
      }
    };
    recognition.onerror = () => {
      setBusyMode(null);
      setStatusNotice('Micro indisponible hors-ligne. Tu peux continuer directement au clavier.');
    };
    recognition.onend = () => {
      setBusyMode(null);
    };

    try {
      recognition.start();
      setStatusNotice('Dictée locale active : parle clairement en français...');
    } catch {
      setBusyMode(null);
      setStatusNotice('Impossible de démarrer le micro. Saisis ta réponse au clavier.');
    }
  };

  const handleToggleVoice = async () => {
    setStatusNotice(null);

    if (isRecording) {
      setIsRecording(false);
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      mediaRecorderRef.current?.stop();
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setBusyMode('voice');
      runBrowserSpeechFallback();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const supportedType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t));
      const recorder = supportedType
        ? new MediaRecorder(stream, { mimeType: supportedType })
        : new MediaRecorder(stream);
      const finalMime = supportedType || recorder.mimeType || 'audio/webm';
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: finalMime });
        setBusyMode('voice');
        const res = await transcribeAudioResilient(blob, chapterContext);
        if (res.ok && res.text) {
          setBusyMode(null);
          onTranscriptionReady(createPendingTranscription('voice', res.text));
        } else if (res.message) {
          setBusyMode(null);
          setStatusNotice(res.message);
        } else {
          runBrowserSpeechFallback();
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecordingSec(0);
      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        setRecordingSec((s) => s + 1);
      }, 1000);
    } catch {
      setBusyMode('voice');
      runBrowserSpeechFallback();
    }
  };

  const handlePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setStatusNotice(null);
    const previewUrl = URL.createObjectURL(file);
    setPhotoThumb(previewUrl);
    setBusyMode('photo');

    const compressed = await compressImageForOcr(file);
    const res = await recognizePhotoResilient(compressed, exerciseId);
    setBusyMode(null);

    if (res.ok && res.text) {
      onTranscriptionReady(createPendingTranscription('photo', res.text, previewUrl));
    } else if (res.message) {
      setStatusNotice(res.message);
    } else if (typeof navigator !== 'undefined' && navigator.onLine) {
      setStatusNotice(
        'Le serveur OCR Kaggle n’a pas répondu à temps (vérifie KAGGLE_SERVER_URL sur Render). Tu peux réessayer ou saisir ta démarche au clavier.'
      );
    } else {
      setStatusNotice(
        'Mode hors-ligne : photo sauvegardée localement pour analyse au retour du réseau — tu peux saisir ta réponse ci-dessous.'
      );
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <section className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-sm">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-extrabold uppercase tracking-wide text-[#111827]">
          Ta réponse (Clavier, Voix ou Photo)
        </span>
        <span className="text-[11px] text-gray-500">
          Exemples : 10 · 2/15 · 0,39 · C(5,3) · 6 / 12 / 16
        </span>
      </div>

      {/* Pavé Maths rapide */}
      <div className="mb-3 flex flex-wrap gap-1.5">
        {MATH_KEYS.map((key) => (
          <button
            key={key}
            type="button"
            disabled={disabled}
            onClick={() => insertMathKey(key)}
            className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-1 font-mono text-xs font-bold text-[#111827] transition hover:border-[#111827] hover:bg-[#FFD700]/25 disabled:opacity-40"
          >
            {key}
          </button>
        ))}
      </div>

      {/* Saisie clavier + bouton Envoyer */}
      <form onSubmit={handleKeyboardSubmit} className="flex gap-2">
        <input
          ref={inputRef}
          type="text"
          value={text}
          disabled={disabled}
          onChange={(e) => setText(e.target.value)}
          placeholder="Écris ta démarche ou ton résultat..."
          className="min-w-0 flex-1 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 text-sm text-[#111827] placeholder:text-gray-400 focus:border-[#111827] focus:bg-white focus:outline-none"
        />
        <button
          type="submit"
          disabled={!text.trim() || disabled}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#FFD700] px-4 py-2.5 text-xs font-extrabold text-[#111827] shadow-sm transition hover:bg-[#FACC15] disabled:opacity-45"
        >
          <Send className="h-4 w-4" />
          <span className="hidden sm:inline">Vérifier</span>
        </button>
      </form>

      {/* Boutons multimodaux : Note Vocale + Photo du Cahier */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleToggleVoice}
          disabled={disabled || busyMode === 'photo'}
          className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
            isRecording
              ? 'border-[#EA580C] bg-[#EA580C] text-white'
              : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#111827] hover:border-[#111827] hover:bg-gray-100'
          }`}
        >
          {busyMode === 'voice' ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : isRecording ? (
            <Square className="h-3.5 w-3.5 fill-current" />
          ) : (
            <Mic className="h-4 w-4" />
          )}
          {isRecording ? (
            <span>Arrêter ({formatTimer(recordingSec)})</span>
          ) : busyMode === 'voice' ? (
            <span>Transcription...</span>
          ) : (
            <span>Note vocale</span>
          )}
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handlePhotoSelected}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={disabled || isRecording || busyMode === 'voice'}
          className="inline-flex items-center gap-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2 text-xs font-bold text-[#111827] transition hover:border-[#111827] hover:bg-gray-100 disabled:opacity-45"
        >
          {busyMode === 'photo' ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Camera className="h-4 w-4" />
          )}
          <span>{busyMode === 'photo' ? 'Lecture de la photo...' : 'Photo du cahier'}</span>
        </button>

        {photoThumb && (
          <img
            src={photoThumb}
            alt="Miniature du cahier"
            className="h-9 w-9 rounded-lg border border-[#E5E7EB] object-cover"
          />
        )}
      </div>

      {statusNotice && (
        <div className="mt-3 rounded-xl border border-[#FFD700] bg-[#FFD700]/15 px-3 py-2 text-xs leading-relaxed text-[#111827]">
          {statusNotice}
        </div>
      )}
    </section>
  );
};

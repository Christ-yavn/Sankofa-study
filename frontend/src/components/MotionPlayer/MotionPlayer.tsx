import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { fetchSyncedTts, type TtsVoiceId } from '../../api/client';
import type { WordTiming } from '../../db/sankofaDb';
import type { MotionCapsule, MotionScene, SliderSpec } from '../../types/curriculum';
import { TEMPLATE_REGISTRY } from './templates';

interface MotionPlayerProps {
  capsule: MotionCapsule;
  overrideTitle?: string | null;
  overrideScenes?: MotionScene[] | null;
  simpleFrench: boolean;
  onToggleSimpleFrench: () => void;
  onVideoCompleted: () => void;
}

const SPEEDS = [0.75, 1, 1.25] as const;

const VOICE_OPTIONS: Array<{ id: TtsVoiceId; label: string }> = [
  { id: 'olin', label: 'Olin FR' },
  { id: 'vivienne', label: 'Vivienne' },
  { id: 'denise', label: 'Denise' },
  { id: 'henri', label: 'Henri' },
];

/**
 * Sélectionne la voix française la plus chaleureuse et naturelle disponible localement
 * (utilisée uniquement en repli hors-ligne quand la voix neurale n'est pas encore en cache).
 */
function pickWarmFrenchBrowserVoice(preferredVoice: TtsVoiceId): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const frVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('fr'));
  if (!frVoices.length) return null;

  const preferMale = preferredVoice === 'olin' || preferredVoice === 'henri';

  const scoreVoice = (v: SpeechSynthesisVoice): number => {
    const name = v.name.toLowerCase();
    let score = 0;
    if (v.lang.toLowerCase() === 'fr-fr') score += 20;
    if (name.includes('natural') || name.includes('neural') || name.includes('online')) score += 60;
    if (name.includes('vivienne')) score += preferMale ? 25 : 80;
    if (name.includes('denise')) score += preferMale ? 25 : 75;
    if (name.includes('remy') || name.includes('rémy')) score += preferMale ? 90 : 25;
    if (name.includes('henri')) score += preferMale ? 80 : 25;
    if (name.includes('google français') || name.includes('google francais')) score += 55;
    if (name.includes('amélie') || name.includes('amelie') || name.includes('audrey')) score += preferMale ? 20 : 50;
    if (name.includes('thomas') || name.includes('nicolas')) score += preferMale ? 55 : 20;
    if (name.includes('enhanced') || name.includes('premium')) score += 35;
    if (name.includes('espeak') || name.includes('compact')) score -= 40;
    return score;
  };

  return [...frVoices].sort((a, b) => scoreVoice(b) - scoreVoice(a))[0] ?? frVoices[0];
}

function normalizeFrenchMathForSpeech(text: string): string {
  return text
    .replace(/\b[Cc]ard\s*\(/g, 'cardinal de (')
    .replace(/\b([0-9]+|[a-zA-Z])!/g, 'factorielle $1')
    .replace(/∪/g, ' union ')
    .replace(/∩/g, ' inter ')
    .replace(/∅/g, ' ensemble vide ')
    .replace(/Ω/g, ' oméga ')
    .replace(/Δ/g, ' delta ')
    .replace(/ℝ/g, ' grand R ')
    .replace(/∈/g, ' appartient à ')
    .replace(/∉/g, " n'appartient pas à ")
    .replace(/≤/g, ' inférieur ou égal à ')
    .replace(/≥/g, ' supérieur ou égal à ')
    .replace(/≠/g, ' différent de ')
    .replace(/×/g, ' fois ')
    .replace(/−/g, ' moins ')
    .replace(/√/g, ' racine carrée de ')
    .replace(/²/g, ' au carré')
    .replace(/³/g, ' au cube')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Construit les intervalles de caractères [start, end] de chaque mot du sous-titre. */
function buildWordSpans(text: string): Array<{ word: string; start: number; end: number }> {
  const spans: Array<{ word: string; start: number; end: number }> = [];
  const regex = /\S+/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    spans.push({
      word: match[0],
      start: match.index,
      end: match.index + match[0].length,
    });
  }
  return spans;
}

/** Estime la durée naturelle de lecture d'un texte français (en secondes) à 1x. */
function estimateNaturalDurationSec(wordCount: number): number {
  return Math.max(4.5, (wordCount / 2.65) + 0.6);
}

/** Associe le temps audio réel (ms) à l'index exact du mot prononcé. */
function resolveWordIndexFromTimings(
  currentMs: number,
  wordTimings: WordTiming[],
  totalWords: number
): number {
  if (!wordTimings.length || totalWords <= 0) return -1;
  // Légère anticipation (+35 ms) pour que le surlignage visuel paraisse parfaitement synchrone avec l'oreille
  const probeMs = currentMs + 35;
  let matchedTimingIdx = 0;
  for (let i = 0; i < wordTimings.length; i += 1) {
    if (probeMs >= wordTimings[i].start_ms) {
      matchedTimingIdx = i;
    } else {
      break;
    }
  }
  // Mapping proportionnel sûr si la ponctuation diffère entre les tokens WordBoundary et split(/\s+/)
  if (wordTimings.length === totalWords) {
    return matchedTimingIdx;
  }
  const ratio = matchedTimingIdx / Math.max(1, wordTimings.length - 1);
  return Math.min(totalWords - 1, Math.round(ratio * (totalWords - 1)));
}

export const MotionPlayer: React.FC<MotionPlayerProps> = ({
  capsule,
  overrideTitle,
  overrideScenes,
  simpleFrench,
  onToggleSimpleFrench,
  onVideoCompleted,
}) => {
  const scenes = overrideScenes && overrideScenes.length > 0 ? overrideScenes : capsule.scenes;
  const activeTitle = overrideTitle || capsule.title;

  const [sceneIdx, setSceneIdx] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [sceneProgress, setSceneProgress] = useState<number>(0);
  const [highlightedWordIndex, setHighlightedWordIndex] = useState<number>(0);
  const [speed, setSpeed] = useState<number>(1);
  const [audioEnabled, setAudioEnabled] = useState<boolean>(true);
  const [voiceId, setVoiceId] = useState<TtsVoiceId>('olin');
  const [activeVoiceEngine, setActiveVoiceEngine] = useState<'neural' | 'browser' | 'muted'>('neural');
  const [sliderValues, setSliderValues] = useState<Record<string, number>>({});

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const rafRef = useRef<number | null>(null);
  const wordTimingsRef = useRef<WordTiming[]>([]);
  const audioDurationMsRef = useRef<number>(0);
  const speedRef = useRef<number>(speed);
  speedRef.current = speed;

  // Refs pour synchronisation fluide Web Speech API (hors-ligne)
  const speechAnchorRef = useRef<{
    active: boolean;
    startedAtMs: number;
    estimatedDurationMs: number;
    lastBoundaryProgress: number;
    lastBoundaryWordIdx: number;
    hasRealBoundary: boolean;
  }>({
    active: false,
    startedAtMs: 0,
    estimatedDurationMs: 6000,
    lastBoundaryProgress: 0,
    lastBoundaryWordIdx: 0,
    hasRealBoundary: false,
  });

  const currentScene = scenes[Math.min(sceneIdx, scenes.length - 1)];

  const subtitleText = simpleFrench
    ? currentScene.narration_simple_fr
    : currentScene.narration_fr;

  const wordSpans = useMemo(() => buildWordSpans(subtitleText), [subtitleText]);
  const words = useMemo(() => wordSpans.map((s) => s.word), [wordSpans]);

  const sliders = useMemo<SliderSpec[]>(() => {
    const raw = currentScene?.props?.sliders;
    return Array.isArray(raw) ? (raw as SliderSpec[]) : [];
  }, [currentScene]);

  const stopRaf = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const stopSpeech = useCallback(() => {
    stopRaf();
    speechAnchorRef.current.active = false;
    wordTimingsRef.current = [];
    audioDurationMsRef.current = 0;

    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, [stopRaf]);

  const advanceToNextScene = useCallback(() => {
    setSceneIdx((prev) => {
      if (prev < scenes.length - 1) {
        setSceneProgress(0);
        setHighlightedWordIndex(0);
        return prev + 1;
      }
      setSceneProgress(1);
      setIsPlaying(false);
      onVideoCompleted();
      return prev;
    });
  }, [scenes.length, onVideoCompleted]);

  // Réinitialisation lors d'un changement de capsule ou de "Façon"
  useEffect(() => {
    stopSpeech();
    setSceneIdx(0);
    setSceneProgress(0);
    setHighlightedWordIndex(0);
    setIsPlaying(false);
  }, [capsule.node_id, overrideTitle, stopSpeech]);

  // Initialisation des valeurs par défaut des curseurs de la scène courante
  useEffect(() => {
    const defaults: Record<string, number> = {};
    for (const s of sliders) {
      defaults[s.name] = s.default;
    }
    setSliderValues(defaults);
  }, [currentScene.scene_id, sliders]);

  // Mise à jour instantanée de la vitesse sur l'audio neural en cours sans coupure
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed]);

  // Préchargement silencieux de la scène suivante pour une transition à 0 ms de latence
  useEffect(() => {
    if (!isPlaying || !audioEnabled) return;
    const nextScene = scenes[sceneIdx + 1];
    if (!nextScene) return;
    const nextText = simpleFrench ? nextScene.narration_simple_fr : nextScene.narration_fr;
    void fetchSyncedTts(nextText, voiceId);
  }, [isPlaying, audioEnabled, sceneIdx, scenes, simpleFrench, voiceId]);

  // Moteur maître 60fps synchronisé sur l'horloge audio réelle (Audio Neural -> Web Speech onboundary -> Lecture muette)
  useEffect(() => {
    stopSpeech();
    if (!isPlaying) return;

    let cancelled = false;
    const totalWords = Math.max(1, words.length);
    const estDurationMs = estimateNaturalDurationSec(totalWords) * 1000;

    const startSilentClock = () => {
      setActiveVoiceEngine('muted');
      let lastFrameMs = performance.now();
      let elapsedMs = 0;

      const tick = (now: number) => {
        if (cancelled) return;
        const dt = Math.min(80, now - lastFrameMs);
        lastFrameMs = now;
        elapsedMs += dt * speedRef.current;

        const progress = Math.min(1, elapsedMs / estDurationMs);
        setSceneProgress(progress);
        setHighlightedWordIndex(Math.min(totalWords - 1, Math.floor(progress * totalWords)));

        if (progress >= 1) {
          advanceToNextScene();
          return;
        }
        rafRef.current = window.requestAnimationFrame(tick);
      };
      rafRef.current = window.requestAnimationFrame(tick);
    };

    if (!audioEnabled) {
      startSilentClock();
      return () => {
        cancelled = true;
        stopSpeech();
      };
    }

    const startAudioSyncLoop = (audio: HTMLAudioElement) => {
      const tick = () => {
        if (cancelled || !audioRef.current) return;
        const currentSec = audio.currentTime;
        const currentMs = currentSec * 1000;
        const realDurationMs =
          Number.isFinite(audio.duration) && audio.duration > 0.2
            ? audio.duration * 1000
            : audioDurationMsRef.current || estDurationMs;

        const progress = Math.min(1, Math.max(0, currentMs / Math.max(500, realDurationMs)));
        setSceneProgress(progress);

        const fromTimings = resolveWordIndexFromTimings(
          currentMs,
          wordTimingsRef.current,
          totalWords
        );
        if (fromTimings >= 0) {
          setHighlightedWordIndex(fromTimings);
        } else {
          setHighlightedWordIndex(Math.min(totalWords - 1, Math.floor(progress * totalWords)));
        }

        if (!audio.ended) {
          rafRef.current = window.requestAnimationFrame(tick);
        }
      };
      rafRef.current = window.requestAnimationFrame(tick);
    };

    const startBrowserSpeechSynced = () => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        startSilentClock();
        return;
      }

      setActiveVoiceEngine('browser');
      const utter = new SpeechSynthesisUtterance(normalizeFrenchMathForSpeech(subtitleText));
      utter.lang = 'fr-FR';
      utter.rate = speedRef.current;
      utter.pitch = voiceId === 'olin' || voiceId === 'henri' ? 0.97 : 1.03;

      const warmVoice = pickWarmFrenchBrowserVoice(voiceId);
      if (warmVoice) {
        utter.voice = warmVoice;
      }

      const scaledEstMs = estDurationMs / Math.max(0.5, speedRef.current);
      speechAnchorRef.current = {
        active: true,
        startedAtMs: performance.now(),
        estimatedDurationMs: scaledEstMs,
        lastBoundaryProgress: 0,
        lastBoundaryWordIdx: 0,
        hasRealBoundary: false,
      };

      utter.onboundary = (event: SpeechSynthesisEvent) => {
        if (cancelled) return;
        if (typeof event.charIndex === 'number') {
          let matchedIdx = 0;
          for (let i = 0; i < wordSpans.length; i += 1) {
            if (event.charIndex >= wordSpans[i].start) {
              matchedIdx = i;
            } else {
              break;
            }
          }
          const exactProgress = Math.min(0.98, (matchedIdx + 0.5) / totalWords);
          speechAnchorRef.current.hasRealBoundary = true;
          speechAnchorRef.current.lastBoundaryWordIdx = matchedIdx;
          speechAnchorRef.current.lastBoundaryProgress = exactProgress;
          setHighlightedWordIndex(matchedIdx);
          setSceneProgress((prev) => Math.max(prev * 0.3 + exactProgress * 0.7, exactProgress));
        }
      };

      utter.onend = () => {
        if (cancelled) return;
        speechAnchorRef.current.active = false;
        stopRaf();
        setSceneProgress(1);
        setHighlightedWordIndex(totalWords - 1);
        window.setTimeout(() => {
          if (!cancelled) advanceToNextScene();
        }, 160);
      };

      utter.onerror = () => {
        if (cancelled) return;
        speechAnchorRef.current.active = false;
        stopRaf();
        startSilentClock();
      };

      // Boucle 60fps pour animer la scène fluidement entre deux événements onboundary
      const tickSpeech = (now: number) => {
        if (cancelled || !speechAnchorRef.current.active) return;
        const anchor = speechAnchorRef.current;
        const elapsed = now - anchor.startedAtMs;
        const timeBasedProgress = Math.min(0.97, elapsed / Math.max(1200, anchor.estimatedDurationMs));

        if (anchor.hasRealBoundary) {
          // Interpolation douce à 60fps vers la position réelle du mot prononcé (zéro retard)
          const target = Math.min(0.99, anchor.lastBoundaryProgress + 1 / (totalWords * 2));
          setSceneProgress((prev) => prev + (target - prev) * 0.22);
        } else {
          setSceneProgress(timeBasedProgress);
          setHighlightedWordIndex(Math.min(totalWords - 1, Math.floor(timeBasedProgress * totalWords)));
        }

        rafRef.current = window.requestAnimationFrame(tickSpeech);
      };

      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utter);
      rafRef.current = window.requestAnimationFrame(tickSpeech);
    };

    (async () => {
      const synced = await fetchSyncedTts(subtitleText, voiceId);
      if (cancelled) return;

      if (synced && synced.blob) {
        setActiveVoiceEngine('neural');
        wordTimingsRef.current = synced.wordTimings;
        audioDurationMsRef.current = synced.durationMs;

        const url = URL.createObjectURL(synced.blob);
        objectUrlRef.current = url;
        const audio = new Audio(url);
        audio.playbackRate = speedRef.current;
        audioRef.current = audio;

        audio.onended = () => {
          if (cancelled) return;
          stopRaf();
          setSceneProgress(1);
          setHighlightedWordIndex(totalWords - 1);
          window.setTimeout(() => {
            if (!cancelled) advanceToNextScene();
          }, 180);
        };

        audio.onerror = () => {
          if (cancelled) return;
          stopRaf();
          startBrowserSpeechSynced();
        };

        try {
          await audio.play();
          if (!cancelled) {
            startAudioSyncLoop(audio);
          }
          return;
        } catch {
          // Si lecture bloquée par le navigateur, repli propre
          if (!cancelled) {
            startBrowserSpeechSynced();
          }
          return;
        }
      }

      startBrowserSpeechSynced();
    })();

    return () => {
      cancelled = true;
      stopSpeech();
    };
  }, [
    isPlaying,
    audioEnabled,
    sceneIdx,
    simpleFrench,
    voiceId,
    currentScene.scene_id,
    subtitleText,
    words.length,
    wordSpans,
    stopSpeech,
    stopRaf,
    advanceToNextScene,
  ]);

  const TemplateComponent = TEMPLATE_REGISTRY[currentScene.visual_type];

  const handleSelectScene = (idx: number) => {
    setSceneIdx(idx);
    setSceneProgress(0);
    setHighlightedWordIndex(0);
  };

  const handleRestart = () => {
    setSceneIdx(0);
    setSceneProgress(0);
    setHighlightedWordIndex(0);
    setIsPlaying(true);
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Bulle d'introduction courte (3 phrases max, style tuteur bienveillant) */}
      <div className="flex items-start gap-3 rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#111827] text-[#FFD700] shadow-sm">
          <Sparkles className="h-4 w-4" />
        </div>
        <div className="space-y-1 text-sm leading-relaxed text-[#374151]">
          {capsule.intro_tutor_3lines.slice(0, 3).map((line, i) => (
            <p key={i} className={i === 0 ? 'font-semibold text-[#111827]' : ''}>
              {line}
            </p>
          ))}
        </div>
      </div>

      {/* Lecteur Cinéma 16:9 haute fluidité 60fps */}
      <div className="overflow-hidden rounded-2xl border border-[#111827] bg-[#0F172A] shadow-xl">
        {/* En-tête discret du lecteur */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#111827] px-4 py-2.5 text-xs text-gray-300">
          <div className="flex min-w-0 items-center gap-2">
            {isPlaying && (
              <span className="inline-flex h-2 w-2 shrink-0 rounded-full bg-[#FFD700] animate-ping" />
            )}
            <span className="truncate font-semibold text-white">{activeTitle}</span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {isPlaying && audioEnabled && (
              <span className="hidden items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-medium text-[#FFD700] sm:inline-flex">
                <Mic className="h-3 w-3" />
                {activeVoiceEngine === 'neural' ? 'Voix naturelle HD' : 'Voix locale'}
              </span>
            )}
            <span className="rounded-full bg-[#FFD700] px-2.5 py-0.5 font-bold text-[#111827]">
              Scène {sceneIdx + 1} / {scenes.length}
            </span>
          </div>
        </div>

        {/* Scène 16:9 animée à 60fps */}
        <div className="relative aspect-video w-full overflow-hidden bg-[radial-gradient(ellipse_at_top,_#1E293B_0%,_#0F172A_65%,_#090D16_100%)] text-white">
          <TemplateComponent
            key={`${currentScene.scene_id}-${overrideTitle ?? 'base'}`}
            propsData={currentScene.props}
            sliderValues={sliderValues}
            progress={isPlaying ? sceneProgress : Math.max(0.75, sceneProgress)}
            isPlaying={isPlaying}
          />

          {/* Bandeau de sous-titres synchronisés mot-à-mot sur la voix */}
          <div className="pointer-events-none absolute inset-x-3 bottom-2.5 flex justify-center">
            <div className="max-w-2xl rounded-xl bg-[#0B1120]/90 px-3.5 py-2 text-center text-xs leading-relaxed text-white shadow-lg ring-1 ring-white/15 backdrop-blur-sm sm:text-sm">
              {words.map((w, idx) => {
                const isCurrent = isPlaying && idx === highlightedWordIndex;
                const isPast = isPlaying && idx < highlightedWordIndex;
                return (
                  <span
                    key={idx}
                    className={`inline-block transition-colors duration-75 ${
                      isCurrent
                        ? 'rounded-md bg-[#FFD700] px-1.5 py-0.5 font-extrabold text-[#111827] shadow-sm'
                        : isPast
                        ? 'px-0.5 text-white'
                        : 'px-0.5 text-gray-300/85'
                    }`}
                  >
                    {w}{' '}
                  </span>
                );
              })}
            </div>
          </div>
        </div>

        {/* Barre de progression fluide 60fps par scène */}
        <div className="flex gap-1.5 bg-[#0B1120] px-4 pt-3">
          {scenes.map((sc, idx) => {
            const pct =
              idx < sceneIdx ? 100 : idx === sceneIdx ? Math.min(100, sceneProgress * 100) : 0;
            return (
              <button
                key={sc.scene_id}
                type="button"
                aria-label={`Aller à la scène ${idx + 1}`}
                onClick={() => handleSelectScene(idx)}
                className="h-2 flex-1 overflow-hidden rounded-full bg-white/15 transition hover:bg-white/25"
              >
                <div
                  className="h-full rounded-full bg-[#FFD700]"
                  style={{ width: `${pct.toFixed(1)}%` }}
                />
              </button>
            );
          })}
        </div>

        {/* Barre de contrôles */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0B1120] px-4 py-3 text-white">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFD700] px-3.5 py-2 text-xs font-extrabold text-[#111827] shadow-sm transition hover:bg-[#FACC15] active:scale-95"
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {isPlaying ? 'Pause' : 'Lire'}
            </button>

            <button
              type="button"
              onClick={() => handleSelectScene(Math.max(0, sceneIdx - 1))}
              disabled={sceneIdx === 0}
              aria-label="Scène précédente"
              className="rounded-lg bg-white/10 p-2 text-gray-200 transition hover:bg-white/20 disabled:opacity-35"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => handleSelectScene(Math.min(scenes.length - 1, sceneIdx + 1))}
              disabled={sceneIdx >= scenes.length - 1}
              aria-label="Scène suivante"
              className="rounded-lg bg-white/10 p-2 text-gray-200 transition hover:bg-white/20 disabled:opacity-35"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={handleRestart}
              aria-label="Rejouer depuis le début"
              className="rounded-lg bg-white/10 p-2 text-gray-200 transition hover:bg-white/20"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Sélecteur de voix chaleureuse */}
            {audioEnabled && (
              <div
                className="flex overflow-hidden rounded-lg border border-white/15 bg-white/5 text-xs"
                title="Choisir la voix du narrateur"
              >
                {VOICE_OPTIONS.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setVoiceId(v.id)}
                    className={`px-2 py-1 font-semibold transition ${
                      voiceId === v.id
                        ? 'bg-[#FFD700] text-[#111827]'
                        : 'text-gray-300 hover:bg-white/10'
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            )}

            <div className="flex overflow-hidden rounded-lg border border-white/15 bg-white/5 text-xs">
              {SPEEDS.map((spVal) => (
                <button
                  key={spVal}
                  type="button"
                  onClick={() => setSpeed(spVal)}
                  className={`px-2 py-1 font-semibold transition ${
                    speed === spVal ? 'bg-[#FFD700] text-[#111827]' : 'text-gray-300 hover:bg-white/10'
                  }`}
                >
                  {spVal}x
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setAudioEnabled((a) => !a)}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                audioEnabled ? 'bg-white/15 text-white' : 'bg-white/5 text-gray-400'
              }`}
            >
              {audioEnabled ? <Volume2 className="h-3.5 w-3.5 text-[#FFD700]" /> : <VolumeX className="h-3.5 w-3.5" />}
              {audioEnabled ? 'Audio ON' : 'Audio OFF'}
            </button>

            <button
              type="button"
              onClick={onToggleSimpleFrench}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                simpleFrench
                  ? 'bg-[#FFD700] text-[#111827]'
                  : 'bg-white/10 text-gray-200 hover:bg-white/20'
              }`}
            >
              Français simplifié
            </button>
          </div>
        </div>
      </div>

      {/* Curseurs interactifs en direct sous la scène */}
      {sliders.length > 0 && (
        <div className="rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-4">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-[#374151]">
              Manipule les valeurs en direct
            </span>
            <span className="text-xs text-gray-500">Fais glisser pour observer l&apos;effet</span>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {sliders.map((sl) => {
              const val = sliderValues[sl.name] ?? sl.default;
              return (
                <label key={sl.name} className="flex flex-col gap-1.5 text-xs font-semibold text-[#111827]">
                  <div className="flex items-center justify-between">
                    <span>{sl.label}</span>
                    <span className="rounded-md bg-[#111827] px-2 py-0.5 font-mono text-xs font-bold text-[#FFD700]">
                      {val}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={sl.min}
                    max={sl.max}
                    value={val}
                    onChange={(e) =>
                      setSliderValues((prev) => ({
                        ...prev,
                        [sl.name]: Number(e.target.value),
                      }))
                    }
                    className="sankofa-slider h-2 w-full cursor-pointer rounded-lg bg-gray-200"
                  />
                </label>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useState } from 'react';
import { CheckCircle2, Cpu, Download, FileJson, FileSpreadsheet, LockOpen } from 'lucide-react';
import { exportAllDataResilient } from '../../api/teacherAdminClient';

const KAGGLE_ROUTES = [
  { route: '/v1/chat', model: 'Qwen2.5-7B-Instruct (4-bit)', gpu: 'cuda:0 (~5,5 Go)', role: 'Tuteur socratique & Façon 2' },
  { route: '/v1/ocr', model: 'Qwen2-VL-7B-Instruct (4-bit)', gpu: 'cuda:0 (~3,5 Go partagé)', role: 'Lecture photo de cahier' },
  { route: '/v1/asr', model: 'faster-whisper-medium (int8)', gpu: 'cuda:1 (~3,5 Go)', role: 'Transcription note vocale fr-FR' },
  { route: '/v1/tts', model: 'Piper TTS (fr_FR-siwis-medium)', gpu: 'CPU / cuda:1 (~0,4 Go)', role: 'Voix off française claire' },
];

export const SovereigntyExportPanel: React.FC = () => {
  const [exportMsg, setExportMsg] = useState<string | null>(null);

  const handleExport = async (format: 'jsonld' | 'csv') => {
    const src = await exportAllDataResilient(format);
    setExportMsg(
      `Export ${format.toUpperCase()} téléchargé (${
        src === 'backend' ? 'généré par le serveur FastAPI' : 'généré 100 % hors-ligne depuis le navigateur'
      }).`
    );
  };

  return (
    <div className="space-y-5">
      {/* Carte Souveraineté & Kaggle Dual T4 */}
      <section className="rounded-2xl border border-[#111827] bg-[#111827] p-5 text-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFD700] px-3 py-0.5 text-[11px] font-black text-[#111827]">
              <LockOpen className="h-3.5 w-3.5" />
              0 API Propriétaire · 100 % Open-Weights
            </span>
            <h2 className="mt-2 text-lg font-extrabold">
              Architecture Souveraine — Serveur Multimodal Kaggle Dual T4
            </h2>
            <p className="mt-1 text-xs text-gray-300">
              Aucun verrouillage éditeur, aucune clé OpenAI/Anthropic/Google payante : les 4
              services tournent sur 2 × NVIDIA T4 (15 Go VRAM chacun) derrière un tunnel HTTPS.
            </p>
          </div>
          <Cpu className="h-8 w-8 text-[#FFD700]" />
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {KAGGLE_ROUTES.map((r) => (
            <div
              key={r.route}
              className="rounded-xl border border-white/15 bg-white/5 p-3.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-extrabold text-[#FFD700]">{r.route}</span>
                <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[10px] text-gray-200">
                  {r.gpu}
                </span>
              </div>
              <p className="mt-1 font-bold text-white">{r.model}</p>
              <p className="mt-0.5 text-[11px] text-gray-300">{r.role}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Scénario 7 : Export ouvert JSON-LD / CSV */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs">
        <span className="rounded-full bg-[#F3F4F6] px-2.5 py-0.5 text-[10px] font-extrabold text-[#111827]">
          Scénario 7 — Portabilité &amp; Export Ouvert
        </span>
        <h3 className="mt-2 text-base font-extrabold text-[#111827]">
          Exporter toutes les données en 1 clic (JSON-LD &amp; CSV)
        </h3>
        <p className="mt-1 text-xs text-[#374151]">
          Permet à un établissement ou au Ministère (MENA) de récupérer instantanément l&apos;ensemble
          des données au format ouvert standard, même sans serveur actif.
        </p>

        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void handleExport('jsonld')}
            className="inline-flex items-center gap-2 rounded-xl bg-[#FFD700] px-4 py-2.5 text-xs font-black text-[#111827] shadow-xs transition hover:bg-[#FACC15]"
          >
            <FileJson className="h-4 w-4" />
            <span>Exporter toutes les données (JSON-LD)</span>
            <Download className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => void handleExport('csv')}
            className="inline-flex items-center gap-2 rounded-xl border border-[#111827] bg-white px-4 py-2.5 text-xs font-extrabold text-[#111827] transition hover:bg-[#F9FAFB]"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>Exporter (CSV)</span>
            <Download className="h-3.5 w-3.5" />
          </button>
        </div>

        {exportMsg && (
          <div className="mt-3 inline-flex items-center gap-2 rounded-xl border border-[#16A34A]/40 bg-[#16A34A]/10 px-3 py-2 text-xs font-semibold text-[#16A34A]">
            <CheckCircle2 className="h-4 w-4" />
            <span>{exportMsg}</span>
          </div>
        )}
      </section>
    </div>
  );
};

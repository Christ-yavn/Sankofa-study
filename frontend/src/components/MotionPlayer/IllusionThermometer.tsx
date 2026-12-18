import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, HelpCircle, RefreshCw } from 'lucide-react';
import { submitThermometerResilient } from '../../api/client';
import type { IllusionThermometerData } from '../../types/curriculum';

interface IllusionThermometerProps {
  nodeId: string;
  data: IllusionThermometerData;
  onPassed: () => void;
  onGoToTd: () => void;
  onNeedWay2: () => void;
}

export const IllusionThermometer: React.FC<IllusionThermometerProps> = ({
  nodeId,
  data,
  onPassed,
  onGoToTd,
  onNeedWay2,
}) => {
  const [selected, setSelected] = useState<number | null>(null);
  const [startedAt, setStartedAt] = useState<number>(() => Date.now());

  useEffect(() => {
    setSelected(null);
    setStartedAt(Date.now());
  }, [nodeId]);

  const isAnswered = selected !== null;
  const isRight = selected === data.correct_index;

  const handleChoose = async (idx: number) => {
    if (isAnswered) return;
    setSelected(idx);
    const elapsedSec = Math.max(0.5, (Date.now() - startedAt) / 1000);
    await submitThermometerResilient(nodeId, idx, Number(elapsedSec.toFixed(1)));
    if (idx === data.correct_index) {
      onPassed();
    }
  };

  return (
    <section className="rounded-2xl border-2 border-[#111827] bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFD700] px-3 py-1 text-xs font-extrabold text-[#111827]">
          <HelpCircle className="h-3.5 w-3.5" />
          Question Flash ({data.time_limit_sec} s)
        </span>
        <span className="text-[11px] font-medium text-gray-500">Vérifie ton déclic</span>
      </div>

      <p className="mb-3.5 text-sm font-semibold leading-snug text-[#111827]">{data.question}</p>

      <div className="grid grid-cols-2 gap-2">
        {data.options.map((opt, idx) => {
          let btnClass =
            'border-[#E5E7EB] bg-[#F9FAFB] text-[#111827] hover:border-[#111827] hover:bg-gray-100';
          if (isAnswered) {
            if (idx === data.correct_index) {
              btnClass = 'border-[#16A34A] bg-[#16A34A]/10 text-[#16A34A] font-bold';
            } else if (idx === selected) {
              btnClass = 'border-[#EA580C] bg-[#EA580C]/10 text-[#EA580C] font-bold';
            } else {
              btnClass = 'border-[#E5E7EB] bg-gray-50 text-gray-400';
            }
          }
          return (
            <button
              key={opt}
              type="button"
              disabled={isAnswered}
              onClick={() => handleChoose(idx)}
              className={`rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${btnClass}`}
            >
              {opt}
            </button>
          );
        })}
      </div>

      {isAnswered && (
        <div
          className={`mt-4 rounded-xl border p-3.5 text-xs leading-relaxed ${
            isRight
              ? 'border-[#16A34A]/40 bg-[#16A34A]/5 text-[#111827]'
              : 'border-[#EA580C]/40 bg-[#EA580C]/5 text-[#111827]'
          }`}
        >
          <div className="mb-1.5 flex items-center gap-1.5 font-bold">
            {isRight ? (
              <>
                <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
                <span className="text-[#16A34A]">Bien joué !</span>
              </>
            ) : (
              <span className="text-[#EA580C]">Presque ! Voyons pourquoi :</span>
            )}
          </div>
          <p className="text-[#374151]">
            {isRight ? data.explanation_if_right : data.explanation_if_wrong}
          </p>

          <div className="mt-3 flex flex-wrap gap-2">
            {isRight ? (
              <button
                type="button"
                onClick={onGoToTd}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#FFD700] px-4 py-2.5 text-xs font-extrabold text-[#111827] shadow-sm transition hover:bg-[#FACC15]"
              >
                J&apos;ai compris → Passer à l&apos;Atelier TD
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onNeedWay2}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#FFD700] px-3 py-2.5 text-xs font-extrabold text-[#111827] transition hover:bg-[#FACC15]"
                >
                  Voir la Façon 2 (autre exemple)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelected(null);
                    setStartedAt(Date.now());
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold text-[#374151] hover:bg-gray-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Réessayer
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
};

import React from 'react';
import { Award, Check, FileText, PenTool, PlayCircle } from 'lucide-react';
import type { LessonStep } from '../../types/curriculum';

interface StepperBarProps {
  activeStep: LessonStep;
  videoCompleted: boolean;
  thermometerPassed: boolean;
  tdCompleted: boolean;
  onSelectStep: (step: LessonStep) => void;
}

const STEPS: Array<{
  id: LessonStep;
  number: string;
  label: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  { id: 'video', number: '1', label: 'Cours Animé', Icon: PlayCircle },
  { id: 'td', number: '2', label: 'Exercices', Icon: PenTool },
  { id: 'pdf', number: '3', label: 'Cours PDF', Icon: FileText },
  { id: 'summary', number: '4', label: 'Bilan', Icon: Award },
];

export const StepperBar: React.FC<StepperBarProps> = ({
  activeStep,
  videoCompleted,
  thermometerPassed,
  tdCompleted,
  onSelectStep,
}) => {
  const isStepDone = (id: LessonStep): boolean => {
    if (id === 'video') return videoCompleted && thermometerPassed;
    if (id === 'td') return tdCompleted;
    if (id === 'pdf') return false;
    return videoCompleted && tdCompleted;
  };

  return (
    <div className="kaggle-card p-2">
      <ol className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {STEPS.map((step) => {
          const isCurrent =
            activeStep === step.id || (step.id === 'video' && activeStep === 'thermometer');
          const done = isStepDone(step.id);
          const Icon = step.Icon;

          return (
            <li key={step.id}>
              <button
                type="button"
                onClick={() => onSelectStep(step.id)}
                className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold transition ${
                  isCurrent
                    ? 'bg-[#FFD700] text-[#111827] shadow-sm'
                    : done
                    ? 'bg-[#16A34A]/10 text-[#111827] hover:bg-[#16A34A]/15'
                    : 'bg-[#F8FAFC] text-[#374151] hover:bg-[#F1F5F9]'
                }`}
              >
                <span
                  className={`flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full px-1 text-[10px] font-extrabold ${
                    isCurrent
                      ? 'bg-[#111827] text-[#FFD700]'
                      : done
                      ? 'bg-[#16A34A] text-white'
                      : 'bg-gray-200 text-[#374151]'
                  }`}
                >
                  {done && !isCurrent ? <Check className="h-3 w-3" /> : step.number}
                </span>
                <Icon className="hidden h-3.5 w-3.5 shrink-0 lg:block" />
                <span className="truncate">{step.label}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
};

import React from 'react';
import { Award, BookOpen, FileText, PenTool, PlayCircle } from 'lucide-react';
import type { LessonStep } from '../../types/curriculum';

interface MobileBottomNavProps {
  activeStep: LessonStep;
  onOpenSidebar: () => void;
  onSelectStep: (step: LessonStep) => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeStep,
  onOpenSidebar,
  onSelectStep,
}) => {
  return (
    <nav
      aria-label="Navigation mobile"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E5E7EB] bg-white px-2 py-1.5 shadow-lg md:hidden"
    >
      <div className="grid grid-cols-5 gap-1">
        <button
          type="button"
          onClick={onOpenSidebar}
          className="flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold text-[#374151] hover:bg-[#F3F4F6]"
        >
          <BookOpen className="h-4 w-4" />
          <span>Plan</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectStep('video')}
          className={`flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-bold transition ${
            activeStep === 'video' || activeStep === 'thermometer'
              ? 'bg-[#FFD700] text-[#111827]'
              : 'text-[#374151] hover:bg-[#F3F4F6]'
          }`}
        >
          <PlayCircle className="h-4 w-4" />
          <span>Cours</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectStep('td')}
          className={`flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-bold transition ${
            activeStep === 'td'
              ? 'bg-[#FFD700] text-[#111827]'
              : 'text-[#374151] hover:bg-[#F3F4F6]'
          }`}
        >
          <PenTool className="h-4 w-4" />
          <span>Exercices</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectStep('pdf')}
          className={`flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-bold transition ${
            activeStep === 'pdf'
              ? 'bg-[#FFD700] text-[#111827]'
              : 'text-[#374151] hover:bg-[#F3F4F6]'
          }`}
        >
          <FileText className="h-4 w-4" />
          <span>PDF</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectStep('summary')}
          className={`flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-bold transition ${
            activeStep === 'summary'
              ? 'bg-[#FFD700] text-[#111827]'
              : 'text-[#374151] hover:bg-[#F3F4F6]'
          }`}
        >
          <Award className="h-4 w-4" />
          <span>Bilan</span>
        </button>
      </div>
    </nav>
  );
};

import type React from 'react';
import type { VisualTemplateType } from '../../../types/curriculum';
import { ChoiceTreeScene } from './ChoiceTreeScene';
import { FunctionGraphScene } from './FunctionGraphScene';
import { LifeAnalogyScene } from './LifeAnalogyScene';
import { OrderSlotsScene } from './OrderSlotsScene';
import { RichCourseBoardScene } from './RichCourseBoardScene';
import { StepFormulaScene } from './StepFormulaScene';
import { UrnSimScene } from './UrnSimScene';
import { VennLabScene } from './VennLabScene';

export interface SceneTemplateProps {
  propsData: Record<string, unknown>;
  sliderValues: Record<string, number>;
  progress: number;
  isPlaying?: boolean;
}

export const TEMPLATE_REGISTRY: Record<VisualTemplateType, React.FC<SceneTemplateProps>> = {
  VENN_LAB: VennLabScene,
  CHOICE_TREE: ChoiceTreeScene,
  ORDER_SLOTS: OrderSlotsScene,
  URN_SIM: UrnSimScene,
  STEP_FORMULA: StepFormulaScene,
  LIFE_ANALOGY: LifeAnalogyScene,
  FUNCTION_GRAPH: FunctionGraphScene,
  RICH_COURSE_BOARD: RichCourseBoardScene,
};

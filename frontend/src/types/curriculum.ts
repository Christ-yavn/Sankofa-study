export type VisualTemplateType =
  | 'VENN_LAB'
  | 'CHOICE_TREE'
  | 'ORDER_SLOTS'
  | 'URN_SIM'
  | 'STEP_FORMULA'
  | 'LIFE_ANALOGY'
  | 'FUNCTION_GRAPH'
  | 'RICH_COURSE_BOARD';

export type ExplanationWay = 'way_1_official' | 'way_2_analogy' | 'way_3_small_numbers';

export type LessonStep = 'video' | 'thermometer' | 'pdf' | 'td' | 'summary';

export type MainTab = 'landing' | 'auth' | 'courses' | 'teacher' | 'admin';

export type UserRole = 'student' | 'teacher';

export interface AuthUser {
  id?: number;
  username: string;
  display_name: string;
  role: UserRole | 'STUDENT' | 'TEACHER' | 'ADMIN' | string;
  classe: string;
  student_id: string;
}

export interface AccessibilitySettings {
  dyslexiaFont: boolean;
  highContrast: boolean;
  simpleFrench: boolean;
}

export interface CoursePdfContent {
  subtitle: string;
  objectives: string[];
  definitions: string[];
  formulas: string[];
  worked_example: string;
  key_trap: string;
}

export interface Chapter {
  id: string;
  lesson_number: number;
  title: string;
  competence_apc: string;
  duration_hours: number;
  source_officielle: string;
  validation_status: string;
  status: 'active' | 'preview';
  nodes: string[];
  course_pdf?: CoursePdfContent;
  official_pdf_file?: string;
}

export interface CausalNode {
  id: string;
  chapter_id: string;
  title: string;
  short_label: string;
  prerequisites: string[];
}

export interface SubtitleCue {
  t_start: number;
  t_end: number;
  text: string;
}

export interface SliderSpec {
  name: string;
  label: string;
  min: number;
  max: number;
  default: number;
}

export interface MotionScene {
  scene_id: string;
  start_sec: number;
  end_sec: number;
  visual_type: VisualTemplateType;
  props: Record<string, unknown>;
  narration_fr: string;
  narration_simple_fr: string;
  subtitles: SubtitleCue[];
}

export interface IllusionThermometerData {
  question: string;
  options: string[];
  correct_index: number;
  time_limit_sec: number;
  explanation_if_right: string;
  explanation_if_wrong: string;
}

export interface FallbackAnalogy {
  mode: string;
  title: string;
  explanation_fr: string;
}

export interface MotionCapsule {
  node_id: string;
  chapter_id: string;
  title: string;
  duration_sec: number;
  offline_ready: boolean;
  intro_tutor_3lines: string[];
  scenes: MotionScene[];
  illusion_thermometer: IllusionThermometerData;
  fallback_analogies: FallbackAnalogy[];
  validation_status?: string;
  teacher_note?: string;
  teacher_edited?: boolean;
  is_blocked_by_teacher?: boolean;
  block_reason?: string | null;
  updated_at?: number;
}

export interface BuggyRule {
  wrong_value: string;
  error_code: string;
  diagnosis_fr: string;
  root_cause_node_id: string;
  socratic_hints: string[];
}

export interface ProtegeChallenge {
  classmate_claim_fr: string;
  key_concepts_to_refute: string[];
  ideal_refutation_fr: string;
}

export interface ExerciseSpec {
  type: 'scalar' | 'rational' | 'tuple';
  expression?: string;
  expressions?: string[];
  expected_exact: string | string[];
}

export interface Exercise {
  id: string;
  chapter_id: string;
  node_id: string;
  title: string;
  difficulty: number;
  source_ref: string;
  statement_fr: string;
  expected_answer: string;
  accepted_forms: string[];
  sympy_spec?: ExerciseSpec;
  buggy_rules: BuggyRule[];
  protege_challenge: ProtegeChallenge;
  validation_status?: string;
  teacher_note?: string;
  teacher_edited?: boolean;
  is_blocked_by_teacher?: boolean;
  block_reason?: string | null;
  updated_at?: number;
}

export interface StudentContestationRecord {
  id: number;
  student_id: string;
  target_node_id: string;
  reason_fr: string;
  requested_action: string;
  status: string;
  teacher_reply_fr?: string;
  resolved_at?: number | null;
  created_at: number;
}

export interface CurriculumData {
  metadata: {
    project: string;
    hackathon: string;
    source_officielle: string;
    validation_status: string;
    offline_ready: boolean;
  };
  chapters: Chapter[];
  causal_graph: {
    nodes: CausalNode[];
    edges: Array<{ from: string; to: string; causal_weight: number }>;
  };
  motion_capsules: Record<string, MotionCapsule>;
  exercises: Exercise[];
}

export interface ReexplainResult {
  node_id: string;
  mode: ExplanationWay;
  title: string;
  explanation_fr: string;
  scenes: MotionScene[];
}

export interface AdaptiveSuggestion {
  target_node_id: string;
  action: 'continue' | 'remediate_way_2' | 'review_spaced' | 'advance';
  reason_simple_fr: string;
}

export interface AttemptEvaluation {
  exercise_id: string;
  is_correct: boolean;
  cheat_attempt: boolean;
  hint_level: number;
  tutor_reply: string;
  error_summary_fr: string | null;
  recommendation: AdaptiveSuggestion | null;
  protege_challenge: ProtegeChallenge | null;
}

export interface ProtegeEvaluation {
  exercise_id: string;
  passed: boolean;
  score: number;
  badge_awarded: string | null;
  feedback_fr: string;
  memo_saved: boolean;
}

export interface PendingTranscription {
  source: 'voice' | 'photo';
  recognizedText: string;
  imagePreviewUrl?: string;
}

export interface ChatTurn {
  id: string;
  role: 'student' | 'tutor';
  text: string;
  cheatShield?: boolean;
  isSuccess?: boolean;
  timestamp: number;
}

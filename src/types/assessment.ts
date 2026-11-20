export type GenderOption = "Laki-laki" | "Perempuan";

export interface ParticipantIdentity {
  fullName: string;
  age: number;
  gender: GenderOption;
  jobPosition: string;
  testDate: string; // YYYY-MM-DD (simulated Asia/Jakarta in Phase 2; server-generated in backend phase)
}

export type QuestionFormat =
  | "disc"
  | "single_choice"
  | "rating_scale"
  | "short_text"
  | "long_text";

export interface QuestionOption {
  id: string;
  label: string;
}

export interface BaseQuestion {
  id: string;
  order: number;
  format: QuestionFormat;
  prompt: string;
  required: boolean;
}

export interface DiscQuestion extends BaseQuestion {
  format: "disc";
  statements: [QuestionOption, QuestionOption, QuestionOption, QuestionOption];
}

export interface SingleChoiceQuestion extends BaseQuestion {
  format: "single_choice";
  options: QuestionOption[];
}

export interface RatingScaleQuestion extends BaseQuestion {
  format: "rating_scale";
  min: number;
  max: number;
  minLabel: string;
  maxLabel: string;
}

export interface TextQuestion extends BaseQuestion {
  format: "short_text" | "long_text";
  placeholder: string;
  maxLength: number;
}

export type AssessmentQuestion =
  | DiscQuestion
  | SingleChoiceQuestion
  | RatingScaleQuestion
  | TextQuestion;

export interface DiscAnswerValue {
  type: "disc";
  mostOptionId: string | null; // P = Paling Menggambarkan Diri
  leastOptionId: string | null; // K = Paling Tidak Menggambarkan Diri
}

export interface SingleChoiceAnswerValue {
  type: "single_choice";
  selectedOptionId: string;
}

export interface RatingScaleAnswerValue {
  type: "rating_scale";
  rating: number;
}

export interface TextAnswerValue {
  type: "text";
  text: string;
}

export type AnswerValue =
  | DiscAnswerValue
  | SingleChoiceAnswerValue
  | RatingScaleAnswerValue
  | TextAnswerValue;

export interface AssessmentTimerConfig {
  enabled: boolean;
  hours: number;
  minutes: number;
}

export interface AssessmentInstructionConfig {
  type: "disc" | "general";
  summary: string;
  bulletPoints: string[];
  guidanceNote: string;
  discExample?: {
    statements: { label: string; isMost?: boolean; isLeast?: boolean }[];
    explanation: string;
  };
}

export interface AssessmentDefinition {
  id: string;
  slug: string;
  order: number;
  title: string;
  categoryLabel: string;
  description: string;
  timer: AssessmentTimerConfig;
  instructions: AssessmentInstructionConfig;
  questions: AssessmentQuestion[];
}

export type AssessmentAttemptStatus =
  | "not_started"
  | "in_progress"
  | "submitted"
  | "time_expired";

export type AutosaveStatus = "idle" | "saving" | "saved" | "error";

export interface AssessmentAttemptState {
  assessmentId: string;
  status: AssessmentAttemptStatus;
  instructionsAcknowledged: boolean;
  currentQuestionIndex: number;
  answers: Record<string, AnswerValue>;
  remainingSeconds: number | null;
  startedAt: string | null;
  deadlineAt: string | null;
  completedAt: string | null;
  completionReason: "manual_submit" | "time_expired" | null;
}

export interface ParticipantFlowState {
  identity: ParticipantIdentity | null;
  activeAssessmentIndex: number;
  attempts: Record<string, AssessmentAttemptState>;
}

export type AppRoute =
  | '/'
  | '/login'
  | '/register'
  | '/forgot-password'
  | '/portal'
  | '/specialist'
  | '/admin'
  | '/panel';

export type UserRoleName =
  | 'super_admin'
  | 'org_manager'
  | 'intake_officer'
  | 'specialist'
  | 'applicant'
  | 'guest';

export interface AuthUser {
  id: number;
  username: string;
  fullName: string;
  email: string;
  mobile: string;
  role: UserRoleName;
  roleLabel: string;
  specialistDomain?: string | null;
  age?: number | null;
  education?: string;
  city?: string;
  occupation?: string;
}

export interface AssessmentDimension {
  id: number;
  code: string;
  title_fa: string;
  description_fa: string;
  sort_order: number;
  questions: Array<{
    id: number;
    dimension_id: number;
    question_text: string;
    question_type: string;
    options: Array<{ label: string; score: number }>;
  }>;
  submission: {
    dimension_id: number;
    score_percent: number;
    risk_level: string;
    submitted_at: string;
  } | null;
}

export interface CourseItem {
  id: number;
  title: string;
  description: string;
  instructor_name: string;
  duration_hours: number;
  is_core_12: number;
  price_toman: number;
  lessons: Array<{
    id: number;
    course_id: number;
    lesson_number: number;
    title: string;
    content_type: string;
    content_body: string;
    duration_minutes: number;
    quiz: Array<{ question: string; options: string[]; correctIndex: number }>;
  }>;
  enrollment: {
    id: number;
    completedLessons: number[];
    quizScores: Record<string, number>;
    progress_percent: number;
    certificate_code: string | null;
    completed_at: string | null;
  } | null;
}

export interface SpecialistItem {
  id: number;
  full_name: string;
  specialty: string;
  domain_code: string;
  license_number: string;
  bio: string;
  avatar_url: string;
  fee_toman: number;
  availableSlots: string[];
}

export interface LifePlanTopic {
  id: number;
  couple_case_id: number;
  topic_key: string;
  topic_label: string;
  partner_a_view: string;
  partner_b_view: string;
  agreement_percent: number;
  disagreement_note: string;
  final_decision: string;
  updated_at: string;
}

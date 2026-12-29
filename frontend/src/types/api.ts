export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface School {
  id: number;
  source: string;
  external_id: number | null;
  name: string;
  short_form: string;
  raw_data?: Record<string, unknown>;
}

export interface Programme {
  id: number;
  name: string;
  short_form: string;
  school: number | null;
  school_name: string | null;
  programme_type: string;
  is_legacy: boolean;
  is_active: boolean;
}

export interface Branch {
  id: number;
  source: string;
  external_id: number | null;
  programme: number | null;
  programme_name: string | null;
  name: string;
  short_form: string;
}

export interface AcademicSession {
  id: number;
  name: string;
  is_active: boolean;
}

export interface Faculty {
  id: number;
  external_id: number;
  name: string;
  registration_no: string;
  kind: string;
  school: number | null;
  school_name: string | null;
  external_school_id: number | null;
  external_school_name: string;
  teaching_schools?: { id: number; name: string; short_form: string }[];
  raw_data?: Record<string, unknown>;
}

export interface Section {
  id: number;
  external_id: number;
  section_name: string;
  semester: string;
  academic_session: number;
  session_name: string;
  batch: string | null;
  academic_year: string | null;
  school: number | null;
  school_name: string | null;
  programme: number | null;
  programme_name: string | null;
  branch: number | null;
  branch_name: string | null;
  enrolled_students: number;
  student_count: number;
  raw_data?: Record<string, unknown>;
}

export interface Subject {
  id: number;
  source: string;
  external_id: number;
  subject_code: string;
  subject_name: string;
  subject_type: string;
  lecture_credits: string | null;
  tutorial_credits: string | null;
  practical_credits: string | null;
  contact_hours: string | null;
  raw_data?: Record<string, unknown>;
}

export interface CurriculumScheme {
  id: number;
  external_id: number | null;
  subject: number;
  subject_code: string;
  subject_name: string;
  subject_type: string;
  programme_name: string | null;
  academic_year: string;
  branch_name: string;
  semester: string;
  curriculum_type: string;
  midterm1: number | null;
  midterm2: number | null;
  class_participation: number | null;
  endterm_theory: number | null;
  endterm_practical: number | null;
  internal_viva: number | null;
  prograssive: number | null;
  lecture_credits: string | null;
  tutorial_credits: string | null;
  practical_credits: string | null;
  total_credits: string | null;
  contact_hours: string | null;
  is_new: string | null;
  introduction_year: string | null;
}

export interface FacultyMapping {
  id: number;
  external_id: number;
  academic_session: number;
  session_name: string;
  faculty: number;
  faculty_name: string;
  faculty_registration_no: string;
  subject: number;
  subject_code: string;
  subject_name: string;
  subject_type: string;
  school: number | null;
  school_name: string | null;
  school_short_form?: string;
  external_school_id: number | null;
  external_school_name: string;
  section: number | null;
  section_name: string | null;
  semester: string | null;
  external_section_id: number | null;
  sub_section_name: string | null;
  student_count: number;
  relationship_status: string;
}

export interface Classroom {
  id: number;
  name: string;
  building: string;
  room_type: 'classroom' | 'laboratory' | 'seminar_hall' | 'auditorium';
  room_type_display: string;
  capacity: number;
  computer_count: number | null;
  equipment: string[];
  has_ac: boolean;
  is_active: boolean;
}

export interface TimetableConfiguration {
  id: number;
  school: number;
  school_name?: string;
  school_short_form?: string;
  name: string;
  working_days: number[];
  day_start_time: string;
  day_end_time: string;
  period_duration_minutes: number;
  lunch_start_time: string;
  lunch_end_time: string;
  practical_consecutive_periods: number;
  max_daily_periods_per_section: number;
  max_daily_periods_per_faculty: number;
  is_default: boolean;
}

export interface TimeSlot {
  id: number;
  configuration: number | null;
  day_of_week: number;
  day_name: string;
  slot_number: number;
  start_time: string;
  end_time: string;
  is_lunch_break: boolean;
  is_active: boolean;
}

export interface FacultyAvailability {
  id: number;
  faculty: number;
  faculty_name: string;
  academic_session: number;
  session_name: string;
  day_of_week: number;
  day_name: string;
  time_slot: number | null;
  slot_label?: string;
  is_available: boolean;
  reason: string;
}

export interface RoomAvailability {
  id: number;
  classroom: number;
  classroom_name: string;
  academic_session: number;
  session_name: string;
  day_of_week: number;
  day_name: string;
  time_slot: number | null;
  slot_label?: string;
  is_available: boolean;
  reason: string;
}

export interface SubjectRequirement {
  id: number;
  subject: number;
  subject_code: string;
  subject_name: string;
  subject_type: string;
  academic_session: number | null;
  programme: number | null;
  semester: string;
  theory_periods_per_week: number;
  tutorial_periods_per_week: number;
  practical_sessions_per_week: number;
  practical_consecutive_periods: number;
  requires_lab: boolean;
  is_admin_override: boolean;
}

export interface TimetableConflictItem {
  description: string;
  [key: string]: unknown;
}

export interface TimetableValidationReport {
  total_clashes: number;
  is_valid: boolean;
  empty_timetable?: boolean;
  faculty_clashes: TimetableConflictItem[];
  room_clashes: TimetableConflictItem[];
  section_clashes: TimetableConflictItem[];
  lunch_violations: TimetableConflictItem[];
  practical_block_violations: TimetableConflictItem[];
  room_suitability_violations: TimetableConflictItem[];
}

export interface Timetable {
  id: number;
  academic_session: number;
  session_name: string;
  programme: number;
  programme_name: string;
  school_id?: number | null;
  semester: string;
  configuration: number;
  configuration_name: string;
  version: number;
  status: 'draft' | 'generated' | 'reviewed' | 'published' | 'revised' | 'archived';
  is_valid: boolean;
  validation_summary: TimetableValidationReport;
  parent_version: number | null;
  entry_count: number;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TimetableEntry {
  id: number;
  timetable: number;
  section: number;
  section_name: string;
  branch_name?: string;
  subject: number;
  subject_code: string;
  subject_name: string;
  faculty: number;
  faculty_name: string;
  classroom: number;
  classroom_name: string;
  classroom_type: string;
  time_slot: number;
  day_of_week: number;
  day_name: string;
  slot_number: number;
  start_time: string;
  end_time: string;
  session_type: 'theory' | 'practical' | 'tutorial';
  is_practical_block: boolean;
  block_group_id: string | null;
  sub_section_name: string | null;
}

export interface TimetableGenerationRun {
  id: number;
  timetable: number | null;
  academic_session: number;
  session_name: string;
  programme: number;
  programme_name: string;
  school_id?: number | null;
  semester: string;
  status: string;
  total_required_sessions: number;
  scheduled_sessions: number;
  clash_count: number;
  report: {
    unscheduled?: { section: string; subject: string; faculty: string; type: string; reason: string }[];
    validation?: TimetableValidationReport;
  };
  started_at: string;
  completed_at: string | null;
}

export interface TimetableChangeLog {
  id: number;
  timetable: number;
  action: string;
  actor_username: string | null;
  description: string;
  created_at: string;
}

export interface ApiSyncLog {
  id: number;
  api_source: string;
  started_at: string;
  completed_at: string | null;
  status: 'running' | 'success' | 'partial' | 'failed';
  total_fetched: number;
  created_count: number;
  updated_count: number;
  skipped_count: number;
  failed_count: number;
  unresolved_count: number;
  error_details: unknown[];
}

export interface DashboardStats {
  counts: {
    schools: number;
    programmes: number;
    branches: number;
    academic_sessions: number;
    faculty: number;
    sections: number;
    subjects: number;
    curriculum_schemes: number;
    faculty_mappings: number;
    classrooms: number;
    timetables: number;
    published_timetables: number;
  };
  recent_syncs: ApiSyncLog[];
}

export interface DynamicFilterOptions {
  schools: School[];
  programmes: Programme[];
  branches?: Branch[];
  batches?: string[];
  sessions?: AcademicSession[];
  semesters: string[];
}

export interface CombinedClassGroup {
  id: number;
  academic_session: number;
  session_name: string;
  programme: number;
  programme_name: string;
  school_id?: number | null;
  semester: string;
  faculty: number;
  faculty_name: string;
  subject: number;
  subject_code: string;
  subject_name: string;
  mapping_ids: number[];
  section_names: string[];
  is_active: boolean;
  created_at: string;
}

export interface CombinedClassCandidateMapping {
  id: number;
  section_id: number;
  section_name: string;
  branch_name: string;
  sub_section_name: string;
  already_combined: boolean;
}

export interface CombinedClassCandidate {
  key: string;
  academic_session: number;
  session_name: string;
  programme: number;
  programme_name: string;
  school_id?: number | null;
  semester: string;
  branches: string[];
  subject: number;
  subject_code: string;
  subject_name: string;
  faculty: number;
  faculty_name: string;
  mappings: CombinedClassCandidateMapping[];
}

export interface SectionRoomScopeItem {
  assignment_id: number | null;
  academic_session: number;
  section: number;
  section_name: string;
  programme_name: string;
  branch_name: string;
  semester: string;
  student_count: number;
  preferred_classroom: number | null;
  preferred_classroom_name: string | null;
  preferred_lab: number | null;
  preferred_lab_name: string | null;
}


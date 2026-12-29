import { apiClient } from './api';
import type {
  AcademicSession,
  Branch,
  Classroom,
  CombinedClassCandidate,
  CombinedClassGroup,
  CurriculumScheme,
  DashboardStats,
  DynamicFilterOptions,
  Faculty,
  FacultyMapping,
  PaginatedResponse,
  Programme,
  RoomAvailability,
  School,
  Section,
  SectionRoomScopeItem,
  Subject,
  SubjectRequirement,
  TimeSlot,
  TimetableConfiguration,
  FacultyAvailability,
} from '../types/api';

export type ListParams = Record<string, string | number | boolean | undefined>;

function cleanParams(params?: ListParams): Record<string, string | number | boolean> {
  const cleaned: Record<string, string | number | boolean> = {};
  if (!params) return cleaned;
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') cleaned[k] = v;
  }
  return cleaned;
}

export async function fetchDashboardStats(): Promise<DashboardStats> {
  const { data } = await apiClient.get<DashboardStats>('/master/dashboard-stats/');
  return data;
}

export async function fetchFilterOptions(params?: ListParams): Promise<DynamicFilterOptions> {
  const { data } = await apiClient.get<DynamicFilterOptions>('/master/filter-options/', {
    params: cleanParams(params),
  });
  return data;
}

export async function fetchSchools(params?: ListParams): Promise<PaginatedResponse<School>> {
  const { data } = await apiClient.get<PaginatedResponse<School>>('/master/schools/', {
    params: cleanParams(params),
  });
  return data;
}

export async function fetchSchoolDetail(id: number): Promise<School> {
  const { data } = await apiClient.get<School>(`/master/schools/${id}/`);
  return data;
}

export async function fetchProgrammes(params?: ListParams): Promise<PaginatedResponse<Programme>> {
  const { data } = await apiClient.get<PaginatedResponse<Programme>>('/master/programmes/', {
    params: cleanParams(params),
  });
  return data;
}

export async function fetchBranches(params?: ListParams): Promise<PaginatedResponse<Branch>> {
  const { data } = await apiClient.get<PaginatedResponse<Branch>>('/master/branches/', {
    params: cleanParams(params),
  });
  return data;
}

export async function fetchAcademicSessions(
  params?: ListParams,
): Promise<PaginatedResponse<AcademicSession>> {
  const { data } = await apiClient.get<PaginatedResponse<AcademicSession>>(
    '/master/academic-sessions/',
    { params: cleanParams(params) },
  );
  return data;
}

export async function fetchFaculty(params?: ListParams): Promise<PaginatedResponse<Faculty>> {
  const { data } = await apiClient.get<PaginatedResponse<Faculty>>('/master/faculty/', {
    params: cleanParams(params),
  });
  return data;
}

export async function fetchFacultyMappings(
  params?: ListParams,
): Promise<PaginatedResponse<FacultyMapping>> {
  const { data } = await apiClient.get<PaginatedResponse<FacultyMapping>>(
    '/master/faculty-mappings/',
    { params: cleanParams(params) },
  );
  return data;
}

export async function fetchSections(params?: ListParams): Promise<PaginatedResponse<Section>> {
  const { data } = await apiClient.get<PaginatedResponse<Section>>('/master/sections/', {
    params: cleanParams(params),
  });
  return data;
}

export async function fetchSubjects(params?: ListParams): Promise<PaginatedResponse<Subject>> {
  const { data } = await apiClient.get<PaginatedResponse<Subject>>('/master/subjects/', {
    params: cleanParams(params),
  });
  return data;
}

export async function fetchCurriculumSchemes(
  params?: ListParams,
): Promise<PaginatedResponse<CurriculumScheme>> {
  const { data } = await apiClient.get<PaginatedResponse<CurriculumScheme>>(
    '/master/curriculum-schemes/',
    { params: cleanParams(params) },
  );
  return data;
}

export async function fetchClassrooms(params?: ListParams): Promise<PaginatedResponse<Classroom>> {
  const { data } = await apiClient.get<PaginatedResponse<Classroom>>('/master/classrooms/', {
    params: cleanParams(params),
  });
  return data;
}

export async function createClassroom(
  payload: Omit<Classroom, 'id' | 'room_type_display'>,
): Promise<Classroom> {
  const { data } = await apiClient.post<Classroom>('/master/classrooms/', payload);
  return data;
}

export async function updateClassroom(
  id: number,
  payload: Partial<Omit<Classroom, 'id' | 'room_type_display'>>,
): Promise<Classroom> {
  const { data } = await apiClient.patch<Classroom>(`/master/classrooms/${id}/`, payload);
  return data;
}

export async function deleteClassroom(id: number): Promise<void> {
  await apiClient.delete(`/master/classrooms/${id}/`);
}

export async function importClassroomsExcel(file: File): Promise<{
  created: number;
  updated: number;
  errors: string[];
}> {
  const form = new FormData();
  form.append('file', file);
  const { data } = await apiClient.post<{
    created: number;
    updated: number;
    errors: string[];
  }>('/master/classrooms/import-excel/', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

export async function exportClassroomsExcel(params?: ListParams): Promise<Blob> {
  const { data } = await apiClient.get('/master/classrooms/export-excel/', {
    params: cleanParams(params),
    responseType: 'blob',
  });
  return data;
}

export async function fetchConfigurations(
  params?: ListParams,
): Promise<PaginatedResponse<TimetableConfiguration>> {
  const { data } = await apiClient.get<PaginatedResponse<TimetableConfiguration>>(
    '/master/configurations/',
    { params: cleanParams(params) },
  );
  return data;
}

export async function createConfiguration(
  payload: Omit<TimetableConfiguration, 'id'>,
): Promise<TimetableConfiguration> {
  const { data } = await apiClient.post<TimetableConfiguration>('/master/configurations/', payload);
  return data;
}

export async function updateConfiguration(
  id: number,
  payload: Partial<Omit<TimetableConfiguration, 'id'>>,
): Promise<TimetableConfiguration> {
  const { data } = await apiClient.patch<TimetableConfiguration>(
    `/master/configurations/${id}/`,
    payload,
  );
  return data;
}

export async function deleteConfiguration(id: number): Promise<void> {
  await apiClient.delete(`/master/configurations/${id}/`);
}

export async function generateTimeSlots(
  configId: number,
  payload: { day_start: string; day_end: string; overwrite: boolean },
): Promise<{ configuration_id: number; count: number; slots: TimeSlot[] }> {
  const { data } = await apiClient.post(
    `/master/configurations/${configId}/generate-slots/`,
    payload,
  );
  return data;
}

export async function fetchTimeSlots(params?: ListParams): Promise<PaginatedResponse<TimeSlot>> {
  const { data } = await apiClient.get<PaginatedResponse<TimeSlot>>('/master/time-slots/', {
    params: cleanParams(params),
  });
  return data;
}

export async function updateTimeSlot(
  id: number,
  payload: Partial<TimeSlot>,
): Promise<TimeSlot> {
  const { data } = await apiClient.patch<TimeSlot>(`/master/time-slots/${id}/`, payload);
  return data;
}

export async function deleteTimeSlot(id: number): Promise<void> {
  await apiClient.delete(`/master/time-slots/${id}/`);
}

export async function fetchSubjectRequirements(
  params?: ListParams,
): Promise<PaginatedResponse<SubjectRequirement>> {
  const { data } = await apiClient.get<PaginatedResponse<SubjectRequirement>>(
    '/master/subject-requirements/',
    { params: cleanParams(params) },
  );
  return data;
}

export async function initializeSubjectRequirements(payload: {
  academic_session: number;
  programme: number;
  semester: string;
  branch?: number;
}): Promise<{ count: number; requirements: SubjectRequirement[] }> {
  const { data } = await apiClient.post('/master/subject-requirements/initialize/', payload);
  return data;
}

export async function resetSubjectRequirements(payload: {
  academic_session: number;
  programme: number;
  semester: string;
  branch?: number;
}): Promise<{ count: number; requirements: SubjectRequirement[] }> {
  const { data } = await apiClient.post('/master/subject-requirements/reset/', payload);
  return data;
}

export async function updateSubjectRequirement(
  id: number,
  payload: Partial<SubjectRequirement>,
): Promise<SubjectRequirement> {
  const { data } = await apiClient.patch<SubjectRequirement>(
    `/master/subject-requirements/${id}/`,
    payload,
  );
  return data;
}

export async function fetchFacultyAvailabilities(
  params?: ListParams,
): Promise<PaginatedResponse<FacultyAvailability>> {
  const { data } = await apiClient.get<PaginatedResponse<FacultyAvailability>>(
    '/master/faculty-availabilities/',
    { params: cleanParams(params) },
  );
  return data;
}

export async function createFacultyAvailability(
  payload: Omit<
    FacultyAvailability,
    'id' | 'faculty_name' | 'session_name' | 'day_name' | 'slot_label'
  >,
): Promise<FacultyAvailability> {
  const { data } = await apiClient.post<FacultyAvailability>(
    '/master/faculty-availabilities/',
    payload,
  );
  return data;
}

export async function applyFacultyTimeWindow(payload: {
  faculty: number;
  academic_session: number;
  configuration: number;
  days: number[];
  mode: 'only_between' | 'unavailable_between';
  start_time: string;
  end_time: string;
  reason?: string;
}): Promise<{ blocked_slots: number; total_checked: number; reason: string }> {
  const { data } = await apiClient.post('/master/faculty-availabilities/apply-window/', payload);
  return data;
}

export async function clearFacultyAvailabilities(payload: {
  faculty: number;
  academic_session?: number;
}): Promise<{ deleted: number }> {
  const { data } = await apiClient.post('/master/faculty-availabilities/clear-faculty/', payload);
  return data;
}

export async function deleteFacultyAvailability(id: number): Promise<void> {
  await apiClient.delete(`/master/faculty-availabilities/${id}/`);
}

export async function fetchRoomAvailabilities(
  params?: ListParams,
): Promise<PaginatedResponse<RoomAvailability>> {
  const { data } = await apiClient.get<PaginatedResponse<RoomAvailability>>(
    '/master/room-availabilities/',
    { params: cleanParams(params) },
  );
  return data;
}

export async function createRoomAvailability(
  payload: Omit<RoomAvailability, 'id' | 'classroom_name' | 'session_name' | 'day_name'>,
): Promise<RoomAvailability> {
  const { data } = await apiClient.post<RoomAvailability>('/master/room-availabilities/', payload);
  return data;
}

export async function deleteRoomAvailability(id: number): Promise<void> {
  await apiClient.delete(`/master/room-availabilities/${id}/`);
}

export async function fetchCombinedClasses(
  params?: ListParams,
): Promise<PaginatedResponse<CombinedClassGroup>> {
  const { data } = await apiClient.get<PaginatedResponse<CombinedClassGroup>>(
    '/master/combined-classes/',
    { params: cleanParams(params) },
  );
  return data;
}

export async function createCombinedClass(payload: {
  academic_session: number;
  programme: number;
  semester: string;
  faculty: number;
  subject: number;
  mapping_ids: number[];
}): Promise<CombinedClassGroup> {
  const { data } = await apiClient.post<CombinedClassGroup>('/master/combined-classes/', payload);
  return data;
}

export async function deleteCombinedClass(id: number): Promise<void> {
  await apiClient.delete(`/master/combined-classes/${id}/`);
}

export async function fetchCombinedClassCandidates(params?: ListParams): Promise<{
  count: number;
  results: CombinedClassCandidate[];
}> {
  const { data } = await apiClient.get<{ count: number; results: CombinedClassCandidate[] }>(
    '/master/combined-classes/candidates/',
    { params: cleanParams(params) },
  );
  return data;
}

export interface SessionFacultyItem {
  id: number;
  name: string;
  registration_no: string;
  mapping_count: number;
  combinable_count: number;
}

export async function fetchCombinedFacultyInSession(
  academicSessionId: number | string,
  schoolId?: number | string,
): Promise<{ count: number; results: SessionFacultyItem[] }> {
  const { data } = await apiClient.get<{ count: number; results: SessionFacultyItem[] }>(
    '/master/combined-classes/faculty-in-session/',
    {
      params: cleanParams({
        academic_session: academicSessionId,
        school: schoolId || undefined,
      }),
    },
  );
  return data;
}

export interface FacultyMappingCombineItem {
  id: number;
  academic_session: number;
  session_name: string;
  programme: number;
  programme_name: string;
  branch_name: string;
  semester: string;
  section_id: number;
  section_name: string;
  sub_section_name: string;
  student_count: number;
  subject: number;
  subject_code: string;
  subject_name: string;
  subject_type: string;
  faculty: number;
  faculty_name: string;
  already_combined: boolean;
}

export async function fetchFacultyMappingsForCombine(params: {
  academic_session: number | string;
  faculty: number | string;
  school?: number | string;
}): Promise<{ count: number; results: FacultyMappingCombineItem[] }> {
  const { data } = await apiClient.get<{ count: number; results: FacultyMappingCombineItem[] }>(
    '/master/combined-classes/faculty-mappings/',
    { params: cleanParams(params) },
  );
  return data;
}

export async function fetchSectionRoomScope(params: {
  academic_session: number | string;
  programme: number | string;
  semester: string;
  branch?: number | string;
}): Promise<{ count: number; results: SectionRoomScopeItem[] }> {
  const { data } = await apiClient.get<{ count: number; results: SectionRoomScopeItem[] }>(
    '/master/section-rooms/scope/',
    { params: cleanParams(params) },
  );
  return data;
}

export async function bulkSaveSectionRooms(payload: {
  assignments: {
    academic_session: number;
    section: number;
    preferred_classroom: number | null;
    preferred_lab: number | null;
  }[];
}): Promise<{ saved: number; cleared: number }> {
  const { data } = await apiClient.post<{ saved: number; cleared: number }>(
    '/master/section-rooms/bulk-save/',
    payload,
  );
  return data;
}


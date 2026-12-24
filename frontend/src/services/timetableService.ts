import { apiClient } from './api';
import type {
  PaginatedResponse,
  Timetable,
  TimetableChangeLog,
  TimetableEntry,
  TimetableGenerationRun,
  TimetableValidationReport,
} from '../types/api';
import type { ListParams } from './masterService';

export async function fetchTimetables(params?: ListParams): Promise<PaginatedResponse<Timetable>> {
  const { data } = await apiClient.get<PaginatedResponse<Timetable>>('/timetable/timetables/', {
    params,
  });
  return data;
}

export async function generateTimetable(payload: {
  academic_session: number;
  programme: number;
  semester: string;
  configuration?: number;
}): Promise<{
  timetable: Timetable;
  generation_run: TimetableGenerationRun;
  validation: TimetableValidationReport;
}> {
  const { data } = await apiClient.post('/timetable/timetables/generate/', payload);
  return data;
}

export async function validateTimetable(id: number): Promise<{
  timetable: Timetable;
  validation: TimetableValidationReport;
}> {
  const { data } = await apiClient.post(`/timetable/timetables/${id}/validate/`);
  return data;
}

export async function reviewTimetable(id: number): Promise<Timetable> {
  const { data } = await apiClient.post<Timetable>(`/timetable/timetables/${id}/review/`);
  return data;
}

export async function publishTimetable(id: number): Promise<Timetable> {
  const { data } = await apiClient.post<Timetable>(`/timetable/timetables/${id}/publish/`);
  return data;
}

export async function reviseTimetable(id: number): Promise<Timetable> {
  const { data } = await apiClient.post<Timetable>(`/timetable/timetables/${id}/revise/`);
  return data;
}

export async function fetchTimetableHistory(id: number): Promise<{
  change_logs: TimetableChangeLog[];
  generation_runs: TimetableGenerationRun[];
}> {
  const { data } = await apiClient.get(`/timetable/timetables/${id}/history/`);
  return data;
}

export async function fetchTimetableEntries(
  params?: ListParams,
): Promise<PaginatedResponse<TimetableEntry>> {
  const { data } = await apiClient.get<PaginatedResponse<TimetableEntry>>('/timetable/entries/', {
    params,
  });
  return data;
}

export async function deleteTimetable(id: number): Promise<void> {
  await apiClient.delete(`/timetable/timetables/${id}/`);
}

export interface SlotOptionsResponse {
  subjects: {
    id: number;
    subject_code: string;
    subject_name: string;
    subject_type: string;
    mapped_faculty_id: number;
    mapped_faculty_name: string;
    mapped_faculty_is_free: boolean;
  }[];
  free_faculty: { id: number; name: string; kind: string }[];
  free_classrooms: { id: number; name: string; room_type: string; capacity: number }[];
}

export async function fetchSlotOptions(
  timetableId: number,
  timeSlotId: number,
  sectionId: number,
): Promise<SlotOptionsResponse> {
  const { data } = await apiClient.get<SlotOptionsResponse>(
    `/timetable/timetables/${timetableId}/slot-options/`,
    { params: { time_slot: timeSlotId, section: sectionId } },
  );
  return data;
}

export async function createTimetableEntry(payload: {
  timetable: number;
  section: number;
  subject?: number;
  custom_subject?: string;
  faculty: number;
  classroom: number;
  time_slot: number;
  session_type: 'theory' | 'practical' | 'tutorial';
}): Promise<TimetableEntry> {
  const { data } = await apiClient.post<TimetableEntry>('/timetable/entries/', payload);
  return data;
}

export async function updateTimetableEntry(
  id: number,
  payload: {
    subject?: number;
    custom_subject?: string;
    faculty?: number;
    classroom?: number;
    session_type?: 'theory' | 'practical' | 'tutorial';
  },
): Promise<TimetableEntry> {
  const { data } = await apiClient.patch<TimetableEntry>(`/timetable/entries/${id}/`, payload);
  return data;
}

export async function deleteTimetableEntry(id: number, removeBlock = false): Promise<void> {
  await apiClient.delete(`/timetable/entries/${id}/`, {
    params: removeBlock ? { remove_block: 'true' } : undefined,
  });
}


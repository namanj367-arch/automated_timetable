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


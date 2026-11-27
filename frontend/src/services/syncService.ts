import { apiClient } from './api';
import type { ApiSyncLog, PaginatedResponse } from '../types/api';

export type SyncSource = 'sections' | 'curriculum_scheme' | 'faculty_mappings' | 'all';

export async function fetchSyncLogs(page = 1): Promise<PaginatedResponse<ApiSyncLog>> {
  const { data } = await apiClient.get<PaginatedResponse<ApiSyncLog>>('/integrations/logs/', {
    params: { page },
  });
  return data;
}

export async function triggerSync(source: SyncSource): Promise<{
  source: SyncSource;
  result?: ApiSyncLog;
  results?: Record<string, ApiSyncLog>;
}> {
  const { data } = await apiClient.post('/integrations/sync/', { source }, { timeout: 180000 });
  return data;
}


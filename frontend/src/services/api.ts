import axios, { AxiosError } from 'axios';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api';

export interface NormalizedApiError {
  message: string;
  status?: number;
  details?: unknown;
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('auth_token');
  if (token) {
    config.headers.Authorization = `Token ${token}`;
  }
  return config;
});

export function extractApiError(error: unknown): NormalizedApiError {
  if (axios.isAxiosError(error)) {
    const axiosErr = error as AxiosError<{ detail?: string }>;
    const status = axiosErr.response?.status;
    const data = axiosErr.response?.data;
    const detailMessage =
      typeof data === 'object' && data !== null && 'detail' in data && data.detail
        ? String(data.detail)
        : typeof data === 'object' && data !== null
        ? Object.entries(data)
            .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : String(v)}`)
            .join(' | ') || axiosErr.message
        : axiosErr.message;
    return {
      message: detailMessage || 'Network or server error occurred.',
      status,
      details: data,
    };
  }
  if (error instanceof Error) {
    return { message: error.message };
  }
  return { message: 'An unexpected error occurred.' };
}

export async function checkBackendHealth(): Promise<{ status: string; service: string }> {
  const response = await apiClient.get<{ status: string; service: string }>('/health/');
  return response.data;
}


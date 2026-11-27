import { apiClient } from './api';
import type { AuthUser } from '../context/AuthContext';

export async function loginUser(
  username: string,
  password: string,
): Promise<{ token: string; user: AuthUser }> {
  const { data } = await apiClient.post<{ token: string; user: AuthUser }>('/auth/login/', {
    username,
    password,
  });
  return data;
}

export async function logoutUser(): Promise<void> {
  await apiClient.post('/auth/logout/');
}

export async function fetchCurrentUser(): Promise<AuthUser> {
  const { data } = await apiClient.get<AuthUser>('/auth/me/');
  return data;
}


import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { fetchCurrentUser, loginUser, logoutUser } from '../services/authService';

export type UserRole = 'administrator' | 'timetable_manager' | 'reviewer' | 'viewer';

export interface AuthUser {
  id?: number;
  username: string;
  email?: string;
  role: UserRole;
}

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  authLoading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  hasRole: (...roles: UserRole[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(Boolean(localStorage.getItem('auth_token')));

  useEffect(() => {
    const token = localStorage.getItem('auth_token');
    if (!token) return;
    fetchCurrentUser()
      .then((u) => setUser(u))
      .catch(() => {
        localStorage.removeItem('auth_token');
        setUser(null);
      })
      .finally(() => setAuthLoading(false));
  }, []);

  const login = async (username: string, password: string) => {
    const res = await loginUser(username, password);
    localStorage.setItem('auth_token', res.token);
    setUser(res.user);
  };

  const logout = async () => {
    try {
      await logoutUser();
    } catch {
      // Ignore errors if token already expired
    } finally {
      localStorage.removeItem('auth_token');
      setUser(null);
    }
  };

  const hasRole = (...roles: UserRole[]) => {
    if (!user) return false;
    return roles.includes(user.role);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: user !== null,
        authLoading,
        login,
        logout,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}

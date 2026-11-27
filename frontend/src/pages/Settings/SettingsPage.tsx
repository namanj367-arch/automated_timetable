import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { LogIn, LogOut, Shield } from 'lucide-react';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { useAuth } from '../../context/AuthContext';
import { extractApiError } from '../../services/api';

interface LoginForm {
  username: string;
  password: string;
}

export function SettingsPage() {
  const { user, isAuthenticated, login, logout } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { register, handleSubmit, reset } = useForm<LoginForm>();

  const onSubmit = async (values: LoginForm) => {
    setSubmitting(true);
    setError(null);
    try {
      await login(values.username, values.password);
      reset();
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-900">Account & Role Settings</h2>
        <p className="text-sm text-slate-500">
          Authenticate to perform role-protected operations (synchronization, generation, review, publication).
        </p>
      </div>

      {error && <ErrorBanner message={error} />}

      {isAuthenticated && user ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <p className="text-base font-semibold text-slate-900">{user.username}</p>
              <p className="text-xs uppercase tracking-wider text-indigo-700 font-medium">
                Role: {user.role.replace(/_/g, ' ')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit(onSubmit)}
          className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
        >
          <h3 className="text-base font-semibold text-slate-900">Sign In</h3>
          <div>
            <label className="block text-xs font-medium text-slate-700">Username</label>
            <input
              {...register('username', { required: true })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Password</label>
            <input
              type="password"
              {...register('password', { required: true })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <LogIn className="h-4 w-4" />
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
      )}
    </div>
  );
}


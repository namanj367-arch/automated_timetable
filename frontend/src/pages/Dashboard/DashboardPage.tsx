import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { LoadingState } from '../../components/common/LoadingState';
import { StatusBadge } from '../../components/common/StatusBadge';
import { extractApiError } from '../../services/api';
import { fetchDashboardStats } from '../../services/masterService';
import type { DashboardStats } from '../../types/api';

export function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDashboardStats();
      setStats(data);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  if (loading) return <LoadingState message="Loading live database statistics..." />;
  if (error) return <ErrorBanner message={error} onRetry={loadStats} />;
  if (!stats) return <EmptyState />;

  const c = stats.counts;
  const statCards = [
    { label: 'Schools', value: c.schools, to: '/master-data' },
    { label: 'Programmes', value: c.programmes, to: '/master-data' },
    { label: 'Branches', value: c.branches, to: '/master-data' },
    { label: 'Academic Sessions', value: c.academic_sessions, to: '/master-data' },
    { label: 'Faculty Members', value: c.faculty, to: '/faculty' },
    { label: 'Sections', value: c.sections, to: '/sections' },
    { label: 'Subjects', value: c.subjects, to: '/subjects' },
    { label: 'Curriculum Schemes', value: c.curriculum_schemes, to: '/subjects' },
    { label: 'Faculty Mappings', value: c.faculty_mappings, to: '/faculty' },
    { label: 'Active Classrooms', value: c.classrooms, to: '/classrooms' },
    { label: 'Timetables', value: c.timetables, to: '/timetables' },
    { label: 'Published Timetables', value: c.published_timetables, to: '/timetables' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">University Dashboard</h2>
          <p className="text-sm text-slate-500">
            Live counts and synchronization activity from the database.
          </p>
        </div>
        <Link
          to="/synchronization"
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          <RefreshCw className="h-4 w-4" />
          Sync External APIs
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {statCards.map((item) => (
          <Link
            key={item.label}
            to={item.to}
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-indigo-300"
          >
            <p className="text-xs font-medium text-slate-500">{item.label}</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900">
              {item.value.toLocaleString()}
            </p>
          </Link>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">Recent Synchronization Activity</h3>
        </div>
        {stats.recent_syncs.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No synchronization runs recorded yet"
              description="Run an API synchronization to import university master records."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Fetched</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3">Updated</th>
                  <th className="px-4 py-3">Failed</th>
                  <th className="px-4 py-3">Started</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stats.recent_syncs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-3 font-medium text-slate-900">{log.api_source}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={log.status} />
                    </td>
                    <td className="px-4 py-3">{log.total_fetched.toLocaleString()}</td>
                    <td className="px-4 py-3">{log.created_count.toLocaleString()}</td>
                    <td className="px-4 py-3">{log.updated_count.toLocaleString()}</td>
                    <td className="px-4 py-3">{log.failed_count}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {new Date(log.started_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}


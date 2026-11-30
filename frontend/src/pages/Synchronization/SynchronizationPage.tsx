import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { DataTable, type Column } from '../../components/common/DataTable';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { Modal } from '../../components/common/Modal';
import { StatusBadge } from '../../components/common/StatusBadge';
import { extractApiError } from '../../services/api';
import {
  fetchSyncLogs,
  triggerSync,
  type SyncSource,
} from '../../services/syncService';
import type { ApiSyncLog } from '../../types/api';

const SYNC_BUTTONS: { source: SyncSource; label: string }[] = [
  { source: 'sections', label: 'Sync Sections' },
  { source: 'curriculum_scheme', label: 'Sync Curriculum Scheme' },
  { source: 'faculty_mappings', label: 'Sync Faculty Mappings' },
  { source: 'all', label: 'Sync All APIs' },
];

const SOURCE_LABELS: Record<string, string> = {
  sections: 'Sections',
  curriculum_scheme: 'Curriculum Scheme',
  faculty_mappings: 'Faculty Mappings',
};

/** Keep only the most recent sync log per API source so each API appears once. */
function latestBySource(logs: ApiSyncLog[]): ApiSyncLog[] {
  const seen = new Map<string, ApiSyncLog>();
  for (const log of logs) {
    if (!seen.has(log.api_source)) {
      seen.set(log.api_source, log);
    }
  }
  const order = ['sections', 'curriculum_scheme', 'faculty_mappings'];
  return Array.from(seen.values()).sort((a, b) => {
    const ia = order.indexOf(a.api_source);
    const ib = order.indexOf(b.api_source);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });
}

export function SynchronizationPage() {
  const [logs, setLogs] = useState<ApiSyncLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncingSource, setSyncingSource] = useState<SyncSource | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorModal, setErrorModal] = useState<unknown[] | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchSyncLogs(1);
      setLogs(latestBySource(res.results));
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const handleSync = async (source: SyncSource) => {
    setSyncingSource(source);
    setError(null);
    setSuccessMsg(null);
    try {
      await triggerSync(source);
      setSuccessMsg(`Synchronization for "${source}" completed.`);
      await loadLogs();
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setSyncingSource(null);
    }
  };

  const columns: Column<ApiSyncLog>[] = [
    {
      key: 'source',
      header: 'API Source',
      render: (r) => (
        <span className="font-medium text-slate-900">
          {SOURCE_LABELS[r.api_source] ?? r.api_source}
        </span>
      ),
    },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'fetched', header: 'Fetched', render: (r) => r.total_fetched.toLocaleString() },
    { key: 'created', header: 'Created', render: (r) => r.created_count.toLocaleString() },
    { key: 'updated', header: 'Updated', render: (r) => r.updated_count.toLocaleString() },
    { key: 'unresolved', header: 'Unresolved', render: (r) => r.unresolved_count },
    { key: 'failed', header: 'Failed', render: (r) => r.failed_count },
    {
      key: 'started',
      header: 'Last Synced',
      render: (r) => <span className="text-xs text-slate-500">{new Date(r.started_at).toLocaleString()}</span>,
    },
    {
      key: 'errors',
      header: 'Errors',
      render: (r) =>
        r.error_details.length > 0 ? (
          <button
            type="button"
            onClick={() => setErrorModal(r.error_details)}
            className="text-xs font-medium text-red-600 hover:underline"
          >
            View ({r.error_details.length})
          </button>
        ) : (
          <span className="text-xs text-slate-400">None</span>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-slate-900">API Synchronization</h2>
        <p className="text-sm text-slate-500">
          Synchronize university data through the Django backend integration layer.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        {SYNC_BUTTONS.map(({ source, label }) => (
          <button
            key={source}
            type="button"
            disabled={syncingSource !== null}
            onClick={() => void handleSync(source)}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition disabled:opacity-50 ${
              source === 'all'
                ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <RefreshCw className={`h-4 w-4 ${syncingSource === source ? 'animate-spin' : ''}`} />
            {syncingSource === source ? 'Synchronizing...' : label}
          </button>
        ))}
      </div>

      {error && <ErrorBanner message={error} onRetry={loadLogs} />}
      {successMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {successMsg}
        </div>
      )}

      <DataTable
        columns={columns}
        rows={logs}
        rowKey={(r) => r.id}
        loading={loading}
        emptyTitle="No synchronization runs yet"
        emptyDescription="Click a sync button above to fetch data from the university APIs."
      />

      <Modal
        open={errorModal !== null}
        title="Synchronization Error & Unresolved Details"
        onClose={() => setErrorModal(null)}
      >
        <pre className="overflow-x-auto rounded-lg bg-slate-900 p-4 text-xs text-slate-100">
          {JSON.stringify(errorModal, null, 2)}
        </pre>
      </Modal>
    </div>
  );
}


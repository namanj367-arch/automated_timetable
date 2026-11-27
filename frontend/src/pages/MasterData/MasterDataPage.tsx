import { useCallback, useEffect, useState } from 'react';
import { DataTable, type Column } from '../../components/common/DataTable';
import { Modal } from '../../components/common/Modal';
import { extractApiError } from '../../services/api';
import {
  fetchAcademicSessions,
  fetchBranches,
  fetchProgrammes,
  fetchSchoolDetail,
  fetchSchools,
} from '../../services/masterService';
import type { AcademicSession, Branch, Programme, School } from '../../types/api';

type TabKey = 'schools' | 'programmes' | 'branches' | 'sessions';

export function MasterDataPage() {
  const [tab, setTab] = useState<TabKey>('schools');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [totalCount, setTotalCount] = useState(0);

  const [schools, setSchools] = useState<School[]>([]);
  const [programmes, setProgrammes] = useState<Programme[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [rawModal, setRawModal] = useState<{ title: string; data: unknown } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = { page, search: search || undefined };
      if (tab === 'schools') {
        const res = await fetchSchools(params);
        setSchools(res.results);
        setTotalCount(res.count);
      } else if (tab === 'programmes') {
        const res = await fetchProgrammes(params);
        setProgrammes(res.results);
        setTotalCount(res.count);
      } else if (tab === 'branches') {
        const res = await fetchBranches(params);
        setBranches(res.results);
        setTotalCount(res.count);
      } else {
        const res = await fetchAcademicSessions(params);
        setSessions(res.results);
        setTotalCount(res.count);
      }
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [tab, page, search]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleInspectSchool = async (id: number, name: string) => {
    try {
      const detail = await fetchSchoolDetail(id);
      setRawModal({ title: `Raw API Data: ${name}`, data: detail.raw_data });
    } catch (err) {
      setError(extractApiError(err).message);
    }
  };

  const schoolColumns: Column<School>[] = [
    { key: 'name', header: 'School Name', render: (r) => <span className="font-medium text-slate-900">{r.name}</span> },
    { key: 'short_form', header: 'Short Form', render: (r) => r.short_form || '—' },
    { key: 'source', header: 'Source', render: (r) => r.source },
    { key: 'external_id', header: 'External ID', render: (r) => r.external_id ?? '—' },
    {
      key: 'actions',
      header: 'Raw JSON',
      render: (r) => (
        <button
          type="button"
          onClick={() => void handleInspectSchool(r.id, r.name)}
          className="text-xs font-medium text-indigo-600 hover:underline"
        >
          Inspect
        </button>
      ),
    },
  ];

  const programmeColumns: Column<Programme>[] = [
    { key: 'name', header: 'Programme', render: (r) => <span className="font-medium text-slate-900">{r.name}</span> },
    { key: 'short_form', header: 'Short Form', render: (r) => r.short_form || '—' },
    { key: 'school', header: 'School', render: (r) => r.school_name || '—' },
    { key: 'legacy', header: 'Type', render: (r) => (r.is_legacy ? 'Legacy' : 'Current') },
  ];

  const branchColumns: Column<Branch>[] = [
    { key: 'name', header: 'Branch Name', render: (r) => <span className="font-medium text-slate-900">{r.name}</span> },
    { key: 'short_form', header: 'Short Form', render: (r) => r.short_form || '—' },
    { key: 'programme', header: 'Programme', render: (r) => r.programme_name || '—' },
    { key: 'external_id', header: 'External ID', render: (r) => r.external_id ?? '—' },
  ];

  const sessionColumns: Column<AcademicSession>[] = [
    { key: 'name', header: 'Session', render: (r) => <span className="font-medium text-slate-900">{r.name}</span> },
    { key: 'active', header: 'Status', render: (r) => (r.is_active ? 'Active' : 'Inactive') },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-slate-900">University Master Data</h2>
        <p className="text-sm text-slate-500">
          Read-only view of imported schools, programmes, branches, and academic sessions.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-white p-1">
          {(
            [
              ['schools', 'Schools'],
              ['programmes', 'Programmes'],
              ['branches', 'Branches'],
              ['sessions', 'Academic Sessions'],
            ] as [TabKey, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setTab(key);
                setPage(1);
                setSearch('');
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                tab === key
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search records..."
          className="w-full sm:w-64 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        />
      </div>

      {tab === 'schools' && (
        <DataTable
          columns={schoolColumns}
          rows={schools}
          rowKey={(r) => r.id}
          loading={loading}
          error={error}
          onRetry={loadData}
          page={page}
          totalCount={totalCount}
          onPageChange={setPage}
        />
      )}
      {tab === 'programmes' && (
        <DataTable
          columns={programmeColumns}
          rows={programmes}
          rowKey={(r) => r.id}
          loading={loading}
          error={error}
          onRetry={loadData}
          page={page}
          totalCount={totalCount}
          onPageChange={setPage}
        />
      )}
      {tab === 'branches' && (
        <DataTable
          columns={branchColumns}
          rows={branches}
          rowKey={(r) => r.id}
          loading={loading}
          error={error}
          onRetry={loadData}
          page={page}
          totalCount={totalCount}
          onPageChange={setPage}
        />
      )}
      {tab === 'sessions' && (
        <DataTable
          columns={sessionColumns}
          rows={sessions}
          rowKey={(r) => r.id}
          loading={loading}
          error={error}
          onRetry={loadData}
          page={page}
          totalCount={totalCount}
          onPageChange={setPage}
        />
      )}

      <Modal
        open={rawModal !== null}
        title={rawModal?.title || 'Raw API Data'}
        onClose={() => setRawModal(null)}
      >
        <pre className="overflow-x-auto rounded-lg bg-slate-900 p-4 text-xs text-slate-100">
          {JSON.stringify(rawModal?.data, null, 2)}
        </pre>
      </Modal>
    </div>
  );
}


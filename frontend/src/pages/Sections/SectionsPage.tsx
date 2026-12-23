import { useCallback, useEffect, useState } from 'react';
import { DataTable, type Column } from '../../components/common/DataTable';
import { extractApiError } from '../../services/api';
import {
  fetchAcademicSessions,
  fetchFilterOptions,
  fetchSections,
} from '../../services/masterService';
import type { AcademicSession, DynamicFilterOptions, Section } from '../../types/api';

export function SectionsPage() {
  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [options, setOptions] = useState<DynamicFilterOptions>({
    schools: [],
    programmes: [],
    branches: [],
    sessions: [],
    semesters: [],
  });

  const [schoolId, setSchoolId] = useState('');
  const [programmeId, setProgrammeId] = useState('');
  const [branchId, setBranchId] = useState('');
  const [sessionId, setSessionId] = useState('');
  const [semester, setSemester] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [rows, setRows] = useState<Section[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchAcademicSessions({ page: 1 })
      .then((res) => setSessions(res.results))
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetchFilterOptions({
      school: schoolId || undefined,
      programme: programmeId || undefined,
      branch: branchId || undefined,
      academic_session: sessionId || undefined,
    })
      .then((res) => setOptions(res))
      .catch(() => {});
  }, [schoolId, programmeId, branchId, sessionId]);

  const loadSections = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchSections({
        page,
        search: search || undefined,
        academic_session: sessionId || undefined,
        school: schoolId || undefined,
        programme: programmeId || undefined,
        branch: branchId || undefined,
        semester: semester || undefined,
      });
      setRows(res.results);
      setTotalCount(res.count);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [page, search, sessionId, schoolId, programmeId, branchId, semester]);

  useEffect(() => {
    void loadSections();
  }, [loadSections]);

  const columns: Column<Section>[] = [
    { key: 'name', header: 'Section', render: (r) => <span className="font-medium text-slate-900">{r.section_name}</span> },
    { key: 'session', header: 'Session', render: (r) => r.session_name },
    { key: 'programme', header: 'Programme', render: (r) => r.programme_name || '—' },
    { key: 'branch', header: 'Branch', render: (r) => r.branch_name || '—' },
    { key: 'sem', header: 'Semester', render: (r) => r.semester },
    { key: 'students', header: 'Students', render: (r) => r.student_count },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-slate-900">Sections</h2>
        <p className="text-sm text-slate-500">
          Dynamic dependent filters backed by imported Section records.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <select
          value={schoolId}
          onChange={(e) => {
            setSchoolId(e.target.value);
            setProgrammeId('');
            setBranchId('');
            setSessionId('');
            setSemester('');
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Schools</option>
          {options.schools.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>

        <select
          value={programmeId}
          onChange={(e) => {
            setProgrammeId(e.target.value);
            setBranchId('');
            setSessionId('');
            setSemester('');
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Programmes</option>
          {options.programmes.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <select
          value={branchId}
          onChange={(e) => {
            setBranchId(e.target.value);
            setSessionId('');
            setSemester('');
            setPage(1);
          }}
          disabled={!programmeId}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-50"
        >
          <option value="">All Branches</option>
          {(options.branches || []).map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>

        <select
          value={sessionId}
          onChange={(e) => {
            setSessionId(e.target.value);
            setSemester('');
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Sessions</option>
          {(options.sessions ?? sessions).map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>

        <select
          value={semester}
          onChange={(e) => {
            setSemester(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Semesters</option>
          {options.semesters.map((sem) => (
            <option key={sem} value={sem}>
              {sem}
            </option>
          ))}
        </select>

        <input
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search section..."
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        />
      </div>

      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        loading={loading}
        error={error}
        onRetry={loadSections}
        page={page}
        totalCount={totalCount}
        onPageChange={setPage}
      />
    </div>
  );
}


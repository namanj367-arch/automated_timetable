import { useCallback, useEffect, useState } from 'react';
import { DataTable, type Column } from '../../components/common/DataTable';
import { LoadingState } from '../../components/common/LoadingState';
import { Modal } from '../../components/common/Modal';
import { StatusBadge } from '../../components/common/StatusBadge';
import { extractApiError } from '../../services/api';
import {
  fetchFaculty,
  fetchFacultyMappings,
  fetchSchools,
} from '../../services/masterService';
import type { Faculty, FacultyMapping, School } from '../../types/api';

export function FacultyPage() {
  const [rows, setRows] = useState<Faculty[]>([]);
  const [schools, setSchools] = useState<School[]>([]);
  const [schoolId, setSchoolId] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedFaculty, setSelectedFaculty] = useState<Faculty | null>(null);
  const [allocations, setAllocations] = useState<FacultyMapping[]>([]);
  const [allocLoading, setAllocLoading] = useState(false);

  useEffect(() => {
    fetchSchools({ page: 1 })
      .then((res) => setSchools(res.results))
      .catch(() => { });
  }, []);

  const loadFaculty = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchFaculty({
        page,
        search: search || undefined,
        school: schoolId || undefined,
      });
      setRows(res.results);
      setTotalCount(res.count);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [page, search, schoolId]);

  useEffect(() => {
    void loadFaculty();
  }, [loadFaculty]);

  const openAllocations = async (faculty: Faculty) => {
    setSelectedFaculty(faculty);
    setAllocLoading(true);
    try {
      const res = await fetchFacultyMappings({ faculty: faculty.id });
      setAllocations(res.results);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setAllocLoading(false);
    }
  };

  const columns: Column<Faculty>[] = [
    { key: 'name', header: 'Faculty Name', render: (r) => <span className="font-medium text-slate-900">{r.name}</span> },
    { key: 'reg', header: 'Registration No', render: (r) => r.registration_no || '—' },
    { key: 'kind', header: 'Kind', render: (r) => r.kind || '—' },
    {
      key: 'school',
      header: 'Teaching Schools',
      render: (r) => {
        if (r.teaching_schools && r.teaching_schools.length > 0) {
          return (
            <div className="flex flex-wrap gap-1">
              {r.teaching_schools.map((s) => (
                <span
                  key={s.id}
                  title={s.name}
                  className="inline-block rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700"
                >
                  {s.short_form || s.name}
                </span>
              ))}
            </div>
          );
        }
        return r.school_name || r.external_school_name || '—';
      },
    },
    { key: 'ext', header: 'External ID', render: (r) => r.external_id },
    {
      key: 'allocations',
      header: 'Allocations',
      render: (r) => (
        <button
          type="button"
          onClick={() => void openAllocations(r)}
          className="text-xs font-medium text-indigo-600 hover:underline"
        >
          View Mappings
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-slate-900">Faculty Directory</h2>
        <p className="text-sm text-slate-500">
          Unique faculty members imported from the Faculty Mapping API.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search name or registration no..."
          className="w-full sm:w-64 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        />
        <select
          value={schoolId}
          onChange={(e) => {
            setSchoolId(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Schools</option>
          {schools.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        loading={loading}
        error={error}
        onRetry={loadFaculty}
        page={page}
        totalCount={totalCount}
        onPageChange={setPage}
      />

      <Modal
        open={selectedFaculty !== null}
        title={selectedFaculty ? `Subject Allocations — ${selectedFaculty.name}` : 'Allocations'}
        onClose={() => setSelectedFaculty(null)}
      >
        {allocLoading ? (
          <LoadingState message="Loading faculty mappings..." />
        ) : allocations.length === 0 ? (
          <p className="text-sm text-slate-500">No allocations found for this faculty member.</p>
        ) : (
          <div className="space-y-2.5">
            {allocations.map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-slate-900">
                    {m.subject_code} — {m.subject_name}
                  </p>
                  <p className="text-slate-500">
                    School: {m.school_short_form || m.school_name || m.external_school_name || '—'} | Section:{' '}
                    {m.section_name || `#${m.external_section_id}`} | Sem {m.semester || '—'} | Session {m.session_name}
                    {m.sub_section_name ? ` | Sub-section: ${m.sub_section_name}` : ''}
                  </p>
                </div>
                <StatusBadge status={m.relationship_status} />
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}


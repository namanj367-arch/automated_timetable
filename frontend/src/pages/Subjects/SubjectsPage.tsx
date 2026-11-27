import { useCallback, useEffect, useState } from 'react';
import { DataTable, type Column } from '../../components/common/DataTable';
import { extractApiError } from '../../services/api';
import { fetchCurriculumSchemes, fetchSubjects } from '../../services/masterService';
import type { CurriculumScheme, Subject } from '../../types/api';

export function SubjectsPage() {
  const [view, setView] = useState<'subjects' | 'schemes'>('subjects');
  const [source, setSource] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [schemes, setSchemes] = useState<CurriculumScheme[]>([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (view === 'subjects') {
        const res = await fetchSubjects({
          page,
          search: search || undefined,
          source: source || undefined,
        });
        setSubjects(res.results);
        setTotalCount(res.count);
      } else {
        const res = await fetchCurriculumSchemes({
          page,
          search: search || undefined,
        });
        setSchemes(res.results);
        setTotalCount(res.count);
      }
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [view, page, search, source]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const subjectColumns: Column<Subject>[] = [
    { key: 'code', header: 'Code', render: (r) => <span className="font-mono text-xs font-semibold text-slate-900">{r.subject_code}</span> },
    { key: 'name', header: 'Subject Name', render: (r) => r.subject_name },
    { key: 'type', header: 'Type', render: (r) => r.subject_type },
    { key: 'source', header: 'Source', render: (r) => r.source },
    { key: 'credits', header: 'L / T / P', render: (r) => `${r.lecture_credits ?? '—'} / ${r.tutorial_credits ?? '—'} / ${r.practical_credits ?? '—'}` },
    { key: 'hours', header: 'Contact Hrs', render: (r) => r.contact_hours ?? '—' },
  ];

  const schemeColumns: Column<CurriculumScheme>[] = [
    { key: 'code', header: 'Subject', render: (r) => `${r.subject_code} — ${r.subject_name}` },
    { key: 'prog', header: 'Programme', render: (r) => r.programme_name || '—' },
    { key: 'sem', header: 'Sem', render: (r) => r.semester || '—' },
    { key: 'year', header: 'Year', render: (r) => r.academic_year || '—' },
    { key: 'credits', header: 'Total Credits', render: (r) => r.total_credits ?? '—' },
    { key: 'marks', header: 'MT1 / ETT / ETP', render: (r) => `${r.midterm1 ?? 'null'} / ${r.endterm_theory ?? 'null'} / ${r.endterm_practical ?? 'null'}` },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-slate-900">Subjects & Curriculum Schemes</h2>
        <p className="text-sm text-slate-500">
          Preserves source-aware identities, theory/practical variants, zero values, and nulls.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-lg border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => {
              setView('subjects');
              setPage(1);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${
              view === 'subjects' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Subjects
          </button>
          <button
            type="button"
            onClick={() => {
              setView('schemes');
              setPage(1);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${
              view === 'schemes' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Curriculum Schemes
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {view === 'subjects' && (
            <select
              value={source}
              onChange={(e) => {
                setSource(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">All Sources</option>
              <option value="prabandh">prabandh</option>
              <option value="mis">mis</option>
              <option value="legacy">legacy</option>
            </select>
          )}
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search code or name..."
            className="w-full sm:w-64 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          />
        </div>
      </div>

      {view === 'subjects' ? (
        <DataTable
          columns={subjectColumns}
          rows={subjects}
          rowKey={(r) => r.id}
          loading={loading}
          error={error}
          onRetry={loadData}
          page={page}
          totalCount={totalCount}
          onPageChange={setPage}
        />
      ) : (
        <DataTable
          columns={schemeColumns}
          rows={schemes}
          rowKey={(r) => r.id}
          loading={loading}
          error={error}
          onRetry={loadData}
          page={page}
          totalCount={totalCount}
          onPageChange={setPage}
        />
      )}
    </div>
  );
}


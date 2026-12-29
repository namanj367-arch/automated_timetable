import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Sparkles } from 'lucide-react';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { StatusBadge } from '../../components/common/StatusBadge';
import { extractApiError } from '../../services/api';
import {
  fetchAcademicSessions,
  fetchConfigurations,
  fetchFilterOptions,
  fetchSections,
} from '../../services/masterService';
import { generateTimetable } from '../../services/timetableService';
import type {
  AcademicSession,
  DynamicFilterOptions,
  Section,
  Timetable,
  TimetableConfiguration,
  TimetableGenerationRun,
  TimetableValidationReport,
} from '../../types/api';

export function GenerationPage() {
  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [configs, setConfigs] = useState<TimetableConfiguration[]>([]);
  const [options, setOptions] = useState<DynamicFilterOptions>({
    schools: [],
    programmes: [],
    branches: [],
    batches: [],
    sessions: [],
    semesters: [],
  });
  const [scopeSections, setScopeSections] = useState<Section[]>([]);

  const [schoolId, setSchoolId] = useState('');
  const [programmeId, setProgrammeId] = useState('');
  const [branchId, setBranchId] = useState('');
  const [batch, setBatch] = useState('');
  const [sessionId, setSessionId] = useState('');
  const [semester, setSemester] = useState('');
  const [configId, setConfigId] = useState('');

  const [generating, setGenerating] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<
    {
      timetable: Timetable;
      generation_run: TimetableGenerationRun;
      validation: TimetableValidationReport;
    }[]
  >([]);

  useEffect(() => {
    Promise.all([fetchAcademicSessions(), fetchConfigurations()])
      .then(([sessRes, cfgRes]) => {
        setSessions(sessRes.results);
        setConfigs(cfgRes.results);
        const def = cfgRes.results.find((c) => c.is_default) || cfgRes.results[0];
        if (def) setConfigId(String(def.id));
      })
      .catch((err) => setError(extractApiError(err).message));
  }, []);

  useEffect(() => {
    const selectedProg = options.programmes.find((p) => String(p.id) === programmeId);
    const resolvedSchoolId = schoolId || (selectedProg?.school ? String(selectedProg.school) : '');
    if (!resolvedSchoolId) return;
    const match = configs.find((c) => String(c.school) === resolvedSchoolId);
    if (match) {
      setConfigId(String(match.id));
    }
  }, [schoolId, programmeId, options.programmes, configs]);

  useEffect(() => {
    fetchFilterOptions({
      school: schoolId || undefined,
      programme: programmeId || undefined,
      branch: branchId || undefined,
      batch: batch || undefined,
      semester: semester && semester !== '__ALL__' ? semester : undefined,
    })
      .then((res) => {
        setOptions(res);
        // Auto-select the mapped session when a Semester uniquely maps to 1 session
        if (semester && semester !== '__ALL__' && res.sessions && res.sessions.length === 1) {
          const onlySessionId = String(res.sessions[0].id);
          setSessionId((prev) => (prev === onlySessionId ? prev : onlySessionId));
        }
      })
      .catch(() => {});
  }, [schoolId, programmeId, branchId, batch, semester]);

  useEffect(() => {
    if (!sessionId || !programmeId || !semester) {
      setScopeSections([]);
      return;
    }
    fetchSections({
      academic_session: sessionId,
      programme: programmeId,
      branch: branchId || undefined,
      batch: batch || undefined,
      semester: semester === '__ALL__' ? undefined : semester,
    })
      .then((res) => setScopeSections(res.results))
      .catch(() => setScopeSections([]));
  }, [sessionId, programmeId, branchId, batch, semester]);

  const handleGenerate = async () => {
    if (!sessionId || !programmeId || !semester) {
      setError('Select Academic Session, Programme, and Semester before generating.');
      return;
    }
    const targetSemesters = semester === '__ALL__' ? options.semesters : [semester];
    if (targetSemesters.length === 0) {
      setError('No active semesters found for the selected Programme and Session.');
      return;
    }

    setGenerating(true);
    setError(null);
    setResults([]);
    const collected: {
      timetable: Timetable;
      generation_run: TimetableGenerationRun;
      validation: TimetableValidationReport;
    }[] = [];
    const failures: string[] = [];

    try {
      for (let i = 0; i < targetSemesters.length; i++) {
        const sem = targetSemesters[i];
        setProgressText(
          targetSemesters.length > 1
            ? `Generating ${i + 1}/${targetSemesters.length}: ${sem}...`
            : `Generating ${sem}...`,
        );
        try {
          const res = await generateTimetable({
            academic_session: Number(sessionId),
            programme: Number(programmeId),
            semester: sem,
            configuration: configId ? Number(configId) : undefined,
          });
          collected.push(res);
        } catch (err) {
          failures.push(`${sem}: ${extractApiError(err).message}`);
        }
      }
      setResults(collected);
      if (failures.length > 0) {
        setError(failures.join(' | '));
      }
    } finally {
      setProgressText(null);
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-900">Generate Timetable</h2>
        <p className="text-sm text-slate-500">
          Schedules all sections of a Programme + Semester together with university-wide clash prevention.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-5 py-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Academic Scope</h3>
            <p className="text-xs text-slate-500">
              Choose School, Programme, Branch, Batch, and Semester to map the Session and generate the timetable.
            </p>
          </div>
          {semester && semester !== '__ALL__' && options.sessions && options.sessions.length > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-700">
              Mapped Session: {options.sessions.map((s) => s.name).join(', ')}
            </span>
          )}
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                1. School
              </label>
              <select
                value={schoolId}
                onChange={(e) => {
                  setSchoolId(e.target.value);
                  setProgrammeId('');
                  setBranchId('');
                  setBatch('');
                  setSemester('');
                  setSessionId('');
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              >
                <option value="">Select School...</option>
                {options.schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                2. Programme
              </label>
              <select
                value={programmeId}
                onChange={(e) => {
                  setProgrammeId(e.target.value);
                  setBranchId('');
                  setBatch('');
                  setSemester('');
                  setSessionId('');
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              >
                <option value="">Select Programme...</option>
                {options.programmes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                3. Branch
              </label>
              <select
                value={branchId}
                onChange={(e) => {
                  setBranchId(e.target.value);
                  setBatch('');
                  setSemester('');
                  setSessionId('');
                }}
                disabled={!programmeId}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-400"
              >
                <option value="">All Branches</option>
                {(options.branches || []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                4. Batch
              </label>
              <select
                value={batch}
                onChange={(e) => {
                  setBatch(e.target.value);
                  setSemester('');
                  setSessionId('');
                }}
                disabled={!programmeId}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-400"
              >
                <option value="">All Batches (Show all semesters)</option>
                {(options.batches || []).map((batchVal) => (
                  <option key={batchVal} value={batchVal}>
                    {batchVal}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                5. Semester
              </label>
              <select
                value={semester}
                onChange={(e) => {
                  setSemester(e.target.value);
                  setSessionId('');
                }}
                disabled={!programmeId}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-400"
              >
                <option value="">Select Semester...</option>
                {options.semesters.length > 1 && (
                  <option value="__ALL__">
                    All Semesters ({options.semesters.length})
                  </option>
                )}
                {options.semesters.map((sem) => (
                  <option key={sem} value={sem}>
                    {sem}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                6. Mapped Session
              </label>
              <select
                value={sessionId}
                onChange={(e) => setSessionId(e.target.value)}
                className="w-full rounded-lg border border-indigo-200 bg-indigo-50/40 px-3 py-2 text-sm font-medium text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              >
                <option value="">
                  {semester ? 'Select Session...' : 'Pick Semester first...'}
                </option>
                {(options.sessions ?? sessions).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {scopeSections.length > 0 && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
              <span className="font-semibold">Sections in scope ({scopeSections.length}):</span>{' '}
              {scopeSections.map((s) => `${s.section_name} (${s.student_count} students)`).join(', ')}
            </div>
          )}

          <div className="flex flex-wrap items-end justify-between gap-3 border-t border-slate-100 pt-3.5">
            <div className="w-full sm:w-80">
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Configuration
              </label>
              <select
                value={configId}
                onChange={(e) => setConfigId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              >
                <option value="">Auto (School / Default Config)</option>
                {configs
                  .filter((c) => !schoolId || String(c.school) === schoolId)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.school_short_form || c.school_name
                        ? `[${c.school_short_form || c.school_name}] `
                        : ''}
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>

            <button
              type="button"
              disabled={generating}
              onClick={() => void handleGenerate()}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {generating ? progressText || 'Generating Timetable...' : 'Generate Draft Timetable'}
            </button>
          </div>
        </div>
      </div>

      {error && <ErrorBanner message={error} />}

      {results.map((res) => (
        <div
          key={res.timetable.id}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {res.validation.is_valid ? (
                <CheckCircle2 className="h-6 w-6 text-emerald-600" />
              ) : (
                <AlertTriangle className="h-6 w-6 text-amber-600" />
              )}
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {res.timetable.programme_name} — {res.timetable.semester} (v
                  {res.timetable.version})
                </h3>
                <p className="text-xs text-slate-500">
                  Scheduled {res.generation_run.scheduled_sessions} /{' '}
                  {res.generation_run.total_required_sessions} sessions · Clashes:{' '}
                  {res.validation.total_clashes}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <StatusBadge status={res.timetable.status} />
              <Link
                to={`/timetables?timetable=${res.timetable.id}`}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
              >
                Open in Timetable Viewer →
              </Link>
            </div>
          </div>

          {res.generation_run.report.unscheduled &&
            res.generation_run.report.unscheduled.length > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                <p className="font-semibold">
                  Unscheduled Sessions ({res.generation_run.report.unscheduled.length}):
                </p>
                <ul className="mt-2 list-disc pl-5 space-y-1">
                  {res.generation_run.report.unscheduled.map((u, idx) => (
                    <li key={idx}>
                      {u.section} · {u.subject} ({u.type}) — {u.faculty}: {u.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
        </div>
      ))}
    </div>
  );
}


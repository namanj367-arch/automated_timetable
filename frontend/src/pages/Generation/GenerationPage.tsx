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
    semesters: [],
  });
  const [scopeSections, setScopeSections] = useState<Section[]>([]);

  const [sessionId, setSessionId] = useState('');
  const [schoolId, setSchoolId] = useState('');
  const [programmeId, setProgrammeId] = useState('');
  const [semester, setSemester] = useState('');
  const [configId, setConfigId] = useState('');

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    timetable: Timetable;
    generation_run: TimetableGenerationRun;
    validation: TimetableValidationReport;
  } | null>(null);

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
    fetchFilterOptions({
      academic_session: sessionId || undefined,
      school: schoolId || undefined,
      programme: programmeId || undefined,
    })
      .then(setOptions)
      .catch(() => {});
  }, [sessionId, schoolId, programmeId]);

  useEffect(() => {
    if (!sessionId || !programmeId || !semester) {
      setScopeSections([]);
      return;
    }
    fetchSections({
      academic_session: sessionId,
      programme: programmeId,
      semester,
    })
      .then((res) => setScopeSections(res.results))
      .catch(() => setScopeSections([]));
  }, [sessionId, programmeId, semester]);

  const handleGenerate = async () => {
    if (!sessionId || !programmeId || !semester) {
      setError('Select Academic Session, Programme, and Semester before generating.');
      return;
    }
    setGenerating(true);
    setError(null);
    setResult(null);
    try {
      const res = await generateTimetable({
        academic_session: Number(sessionId),
        programme: Number(programmeId),
        semester,
        configuration: configId ? Number(configId) : undefined,
      });
      setResult(res);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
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

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="block text-xs font-medium text-slate-600">Academic Session</label>
            <select
              value={sessionId}
              onChange={(e) => {
                setSessionId(e.target.value);
                setSchoolId('');
                setProgrammeId('');
                setSemester('');
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Select Session...</option>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">School (Optional)</label>
            <select
              value={schoolId}
              onChange={(e) => {
                setSchoolId(e.target.value);
                setProgrammeId('');
                setSemester('');
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">All Schools</option>
              {options.schools.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">Programme</label>
            <select
              value={programmeId}
              onChange={(e) => {
                setProgrammeId(e.target.value);
                setSemester('');
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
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
            <label className="block text-xs font-medium text-slate-600">Semester</label>
            <select
              value={semester}
              onChange={(e) => setSemester(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Select Semester...</option>
              {options.semesters.map((sem) => (
                <option key={sem} value={sem}>
                  {sem}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">Configuration</label>
            <select
              value={configId}
              onChange={(e) => setConfigId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Default Config</option>
              {configs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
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

        <div className="flex justify-end">
          <button
            type="button"
            disabled={generating}
            onClick={() => void handleGenerate()}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {generating ? 'Generating Timetable...' : 'Generate Draft Timetable'}
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} />}

      {result && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {result.validation.is_valid ? (
                <CheckCircle2 className="h-6 w-6 text-emerald-600" />
              ) : (
                <AlertTriangle className="h-6 w-6 text-amber-600" />
              )}
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {result.timetable.programme_name} — Sem {result.timetable.semester} (v
                  {result.timetable.version})
                </h3>
                <p className="text-xs text-slate-500">
                  Scheduled {result.generation_run.scheduled_sessions} /{' '}
                  {result.generation_run.total_required_sessions} sessions · Clashes:{' '}
                  {result.validation.total_clashes}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <StatusBadge status={result.timetable.status} />
              <Link
                to={`/timetables?timetable=${result.timetable.id}`}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
              >
                Open in Timetable Viewer →
              </Link>
            </div>
          </div>

          {result.generation_run.report.unscheduled &&
            result.generation_run.report.unscheduled.length > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                <p className="font-semibold">
                  Unscheduled Sessions ({result.generation_run.report.unscheduled.length}):
                </p>
                <ul className="mt-2 list-disc pl-5 space-y-1">
                  {result.generation_run.report.unscheduled.map((u, idx) => (
                    <li key={idx}>
                      {u.section} · {u.subject} ({u.type}) — {u.faculty}: {u.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
        </div>
      )}
    </div>
  );
}


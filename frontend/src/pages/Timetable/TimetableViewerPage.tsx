import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Copy, History, ShieldCheck } from 'lucide-react';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { LoadingState } from '../../components/common/LoadingState';
import { Modal } from '../../components/common/Modal';
import { StatusBadge } from '../../components/common/StatusBadge';
import { TimetableGrid } from '../../components/timetable/TimetableGrid';
import { extractApiError } from '../../services/api';
import { fetchTimeSlots } from '../../services/masterService';
import {
  fetchTimetableEntries,
  fetchTimetableHistory,
  fetchTimetables,
  publishTimetable,
  reviewTimetable,
  reviseTimetable,
  validateTimetable,
} from '../../services/timetableService';
import type {
  TimeSlot,
  Timetable,
  TimetableChangeLog,
  TimetableEntry,
  TimetableGenerationRun,
} from '../../types/api';

type ViewMode = 'all' | 'section' | 'faculty' | 'classroom';

export function TimetableViewerPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [timetables, setTimetables] = useState<Timetable[]>([]);
  const [selectedId, setSelectedId] = useState<string>(searchParams.get('timetable') || '');
  const [entries, setEntries] = useState<TimetableEntry[]>([]);
  const [slots, setSlots] = useState<TimeSlot[]>([]);

  const [viewMode, setViewMode] = useState<ViewMode>('all');
  const [entityFilter, setEntityFilter] = useState('');
  const [dayFilter, setDayFilter] = useState<string>('');

  const [loading, setLoading] = useState(true);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyData, setHistoryData] = useState<{
    change_logs: TimetableChangeLog[];
    generation_runs: TimetableGenerationRun[];
  } | null>(null);

  const loadTimetables = useCallback(async () => {
    try {
      const res = await fetchTimetables({ page: 1 });
      setTimetables(res.results);
      if (!selectedId && res.results.length > 0) {
        setSelectedId(String(res.results[0].id));
      }
    } catch (err) {
      setError(extractApiError(err).message);
    }
  }, [selectedId]);

  useEffect(() => {
    void loadTimetables();
  }, [loadTimetables]);

  const activeTimetable = timetables.find((t) => String(t.id) === selectedId) || null;

  const loadEntriesAndSlots = useCallback(async () => {
    if (!activeTimetable) {
      setEntries([]);
      setSlots([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [entriesRes, slotsRes] = await Promise.all([
        fetchTimetableEntries({ timetable: activeTimetable.id, page: 1 }),
        fetchTimeSlots({ configuration: activeTimetable.configuration, page: 1 }),
      ]);
      setEntries(entriesRes.results);
      setSlots(slotsRes.results);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [activeTimetable]);

  useEffect(() => {
    void loadEntriesAndSlots();
  }, [loadEntriesAndSlots]);

  const runAction = async (fn: () => Promise<unknown>, successText: string) => {
    setError(null);
    setActionMsg(null);
    try {
      await fn();
      setActionMsg(successText);
      await loadTimetables();
      await loadEntriesAndSlots();
    } catch (err) {
      setError(extractApiError(err).message);
    }
  };

  const openHistory = async () => {
    if (!activeTimetable) return;
    try {
      const data = await fetchTimetableHistory(activeTimetable.id);
      setHistoryData(data);
      setHistoryOpen(true);
    } catch (err) {
      setError(extractApiError(err).message);
    }
  };

  // Derive unique entity options from loaded entries
  const sectionOptions = Array.from(
    new Map(entries.map((e) => [e.section, e.section_name])).entries(),
  );
  const facultyOptions = Array.from(
    new Map(entries.map((e) => [e.faculty, e.faculty_name])).entries(),
  );
  const classroomOptions = Array.from(
    new Map(entries.map((e) => [e.classroom, e.classroom_name])).entries(),
  );

  const filteredEntries = entries.filter((e) => {
    if (viewMode === 'section' && entityFilter && String(e.section) !== entityFilter) return false;
    if (viewMode === 'faculty' && entityFilter && String(e.faculty) !== entityFilter) return false;
    if (viewMode === 'classroom' && entityFilter && String(e.classroom) !== entityFilter) return false;
    return true;
  });

  const validation = activeTimetable?.validation_summary;
  const conflictGroups = validation
    ? [
        ...(validation.faculty_clashes || []),
        ...(validation.room_clashes || []),
        ...(validation.section_clashes || []),
        ...(validation.lunch_violations || []),
        ...(validation.practical_block_violations || []),
        ...(validation.room_suitability_violations || []),
      ]
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Timetable Viewer & Review</h2>
          <p className="text-sm text-slate-500">
            Inspect weekly, section-wise, faculty-wise, and room-wise schedules, clashes, and versions.
          </p>
        </div>

        <select
          value={selectedId}
          onChange={(e) => {
            setSelectedId(e.target.value);
            setSearchParams(e.target.value ? { timetable: e.target.value } : {});
            setEntityFilter('');
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">Select Timetable Version...</option>
          {timetables.map((t) => (
            <option key={t.id} value={t.id}>
              {t.programme_name} · Sem {t.semester} ({t.session_name}) — v{t.version} [{t.status}]
            </option>
          ))}
        </select>
      </div>

      {error && <ErrorBanner message={error} />}
      {actionMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {actionMsg}
        </div>
      )}

      {!activeTimetable ? (
        <EmptyState
          title="No timetables available"
          description="Generate a timetable from the Generate Timetable page first."
        />
      ) : (
        <>
          {/* Workflow & Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge status={activeTimetable.status} />
              <span
                className={`inline-flex items-center gap-1 text-xs font-medium ${
                  activeTimetable.is_valid ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {activeTimetable.is_valid ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <AlertTriangle className="h-4 w-4" />
                )}
                {activeTimetable.is_valid ? 'Valid (0 Clashes)' : `${conflictGroups.length} Conflicts`}
              </span>
              <span className="text-xs text-slate-500">
                Version {activeTimetable.version} · {activeTimetable.entry_count} entries
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  void runAction(
                    () => validateTimetable(activeTimetable.id),
                    'Clash detection & validation completed.',
                  )
                }
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Validate Clashes
              </button>
              {activeTimetable.status !== 'published' && (
                <button
                  type="button"
                  onClick={() =>
                    void runAction(
                      () => reviewTimetable(activeTimetable.id),
                      'Timetable marked as reviewed.',
                    )
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Mark Reviewed
                </button>
              )}
              {activeTimetable.status !== 'published' && (
                <button
                  type="button"
                  disabled={!activeTimetable.is_valid}
                  onClick={() =>
                    void runAction(
                      () => publishTimetable(activeTimetable.id),
                      `Published v${activeTimetable.version}.`,
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Publish
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  void runAction(
                    () => reviseTimetable(activeTimetable.id),
                    'Created new revision preserving prior version.',
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Copy className="h-3.5 w-3.5" />
                New Revision
              </button>
              <button
                type="button"
                onClick={() => void openHistory()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <History className="h-3.5 w-3.5" />
                History
              </button>
            </div>
          </div>

          {/* Conflict Display */}
          {conflictGroups.length > 0 && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-900">
              <p className="font-semibold">Detected Conflicts ({conflictGroups.length}):</p>
              <ul className="mt-2 list-disc pl-5 space-y-1">
                {conflictGroups.map((c, idx) => (
                  <li key={idx}>{c.description}</li>
                ))}
              </ul>
            </div>
          )}

          {/* View Mode Filters */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex gap-1 rounded-lg border border-slate-200 bg-white p-1">
              {(
                [
                  ['all', 'Programme-wise'],
                  ['section', 'Section-wise'],
                  ['faculty', 'Faculty-wise'],
                  ['classroom', 'Classroom-wise'],
                ] as [ViewMode, string][]
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setViewMode(mode);
                    setEntityFilter('');
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                    viewMode === mode ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {viewMode === 'section' && (
              <select
                value={entityFilter}
                onChange={(e) => setEntityFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              >
                <option value="">All Sections</option>
                {sectionOptions.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            )}
            {viewMode === 'faculty' && (
              <select
                value={entityFilter}
                onChange={(e) => setEntityFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              >
                <option value="">All Faculty</option>
                {facultyOptions.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            )}
            {viewMode === 'classroom' && (
              <select
                value={entityFilter}
                onChange={(e) => setEntityFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              >
                <option value="">All Classrooms</option>
                {classroomOptions.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            )}

            <select
              value={dayFilter}
              onChange={(e) => setDayFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            >
              <option value="">All Days (Weekly)</option>
              <option value="0">Monday</option>
              <option value="1">Tuesday</option>
              <option value="2">Wednesday</option>
              <option value="3">Thursday</option>
              <option value="4">Friday</option>
              <option value="5">Saturday</option>
            </select>
          </div>

          {loading ? (
            <LoadingState message="Loading timetable grid..." />
          ) : (
            <TimetableGrid
              slots={slots}
              entries={filteredEntries}
              dayFilter={dayFilter === '' ? null : Number(dayFilter)}
            />
          )}
        </>
      )}

      <Modal
        open={historyOpen}
        title="Timetable Version & Change History"
        onClose={() => setHistoryOpen(false)}
      >
        {historyData ? (
          <div className="space-y-4 text-xs">
            <div>
              <h4 className="font-semibold text-slate-900">Change Log</h4>
              <ul className="mt-2 space-y-2">
                {historyData.change_logs.map((log) => (
                  <li key={log.id} className="rounded-lg border border-slate-200 p-2.5">
                    <span className="font-semibold uppercase text-indigo-700">{log.action}</span> ·{' '}
                    <span className="text-slate-500">
                      {new Date(log.created_at).toLocaleString()}
                    </span>
                    <p className="mt-1 text-slate-700">{log.description}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}


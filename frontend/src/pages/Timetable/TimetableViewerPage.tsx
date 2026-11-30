import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Copy, History, ShieldCheck, Trash2 } from 'lucide-react';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { LoadingState } from '../../components/common/LoadingState';
import { Modal } from '../../components/common/Modal';
import { StatusBadge } from '../../components/common/StatusBadge';
import { TimetableGrid } from '../../components/timetable/TimetableGrid';
import { extractApiError } from '../../services/api';
import {
  fetchAcademicSessions,
  fetchFilterOptions,
  fetchTimeSlots,
} from '../../services/masterService';
import {
  deleteTimetable,
  fetchTimetableEntries,
  fetchTimetableHistory,
  fetchTimetables,
  publishTimetable,
  reviewTimetable,
  reviseTimetable,
  validateTimetable,
} from '../../services/timetableService';
import type {
  AcademicSession,
  DynamicFilterOptions,
  TimeSlot,
  Timetable,
  TimetableChangeLog,
  TimetableEntry,
  TimetableGenerationRun,
} from '../../types/api';

type ViewMode = 'all' | 'section' | 'faculty' | 'classroom';

export function TimetableViewerPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [filterOpts, setFilterOpts] = useState<DynamicFilterOptions>({
    schools: [],
    programmes: [],
    semesters: [],
  });
  const [schoolFilter, setSchoolFilter] = useState('');
  const [sessionFilter, setSessionFilter] = useState('');
  const [programmeFilter, setProgrammeFilter] = useState('');
  const [semesterFilter, setSemesterFilter] = useState('');

  const [timetables, setTimetables] = useState<Timetable[]>([]);
  const [showOlderVersions, setShowOlderVersions] = useState(false);
  const [selectedId, setSelectedId] = useState<string>(searchParams.get('timetable') || '');
  const [entries, setEntries] = useState<TimetableEntry[]>([]);
  const [slots, setSlots] = useState<TimeSlot[]>([]);

  const [viewMode, setViewMode] = useState<ViewMode>('section');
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

  useEffect(() => {
    fetchAcademicSessions()
      .then((res) => setSessions(res.results))
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetchFilterOptions({
      academic_session: sessionFilter || undefined,
      school: schoolFilter || undefined,
      programme: programmeFilter || undefined,
    })
      .then(setFilterOpts)
      .catch(() => {});
  }, [sessionFilter, schoolFilter, programmeFilter]);

  const loadTimetables = useCallback(async () => {
    try {
      const all: Timetable[] = [];
      let pageNum = 1;
      while (pageNum <= 20) {
        const res = await fetchTimetables({
          page: pageNum,
          academic_session: sessionFilter || undefined,
          programme__school: schoolFilter || undefined,
          programme: programmeFilter || undefined,
          semester: semesterFilter || undefined,
        });
        all.push(...res.results);
        if (!res.next) break;
        pageNum += 1;
      }
      setTimetables(all);
      if (all.length === 0) {
        setSelectedId('');
      } else if (!selectedId || !all.some((t) => String(t.id) === selectedId)) {
        setSelectedId(String(all[0].id));
        setEntityFilter('');
      }
    } catch (err) {
      setError(extractApiError(err).message);
    }
  }, [selectedId, sessionFilter, schoolFilter, programmeFilter, semesterFilter]);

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
      const allEntries: TimetableEntry[] = [];
      let pageNum = 1;
      while (pageNum <= 30) {
        const entriesRes = await fetchTimetableEntries({
          timetable: activeTimetable.id,
          page: pageNum,
        });
        allEntries.push(...entriesRes.results);
        if (!entriesRes.next) break;
        pageNum += 1;
      }
      const slotsRes = await fetchTimeSlots({
        configuration: activeTimetable.configuration,
        page: 1,
      });
      setEntries(allEntries);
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

  // Derive unique entity options (with branch for sections) from loaded entries
  const sectionOptions = Array.from(
    new Map(
      entries.map((e) => [
        e.section,
        { id: e.section, name: e.section_name, branch: e.branch_name || '' },
      ]),
    ).values(),
  ).sort((a, b) => a.name.localeCompare(b.name));

  const facultyOptions = Array.from(
    new Map(entries.map((e) => [e.faculty, e.faculty_name])).entries(),
  ).sort((a, b) => a[1].localeCompare(b[1]));

  const classroomOptions = Array.from(
    new Map(entries.map((e) => [e.classroom, e.classroom_name])).entries(),
  ).sort((a, b) => a[1].localeCompare(b[1]));

  // Auto-select first section when switching to Section-wise or loading a new timetable
  useEffect(() => {
    if (viewMode === 'section' && sectionOptions.length > 0 && !entityFilter) {
      setEntityFilter(String(sectionOptions[0].id));
    }
  }, [viewMode, sectionOptions, entityFilter]);

  const activeSectionMeta =
    viewMode === 'section'
      ? sectionOptions.find((s) => String(s.id) === entityFilter) || null
      : null;

  const filteredEntries = entries.filter((e) => {
    if (viewMode === 'section' && entityFilter && String(e.section) !== entityFilter) return false;
    if (viewMode === 'faculty' && entityFilter && String(e.faculty) !== entityFilter) return false;
    if (viewMode === 'classroom' && entityFilter && String(e.classroom) !== entityFilter) return false;
    return true;
  });

  // Keep latest version per (session, programme, semester) unless showOlderVersions is enabled
  const visibleTimetables = showOlderVersions
    ? timetables
    : Array.from(
        timetables
          .reduce((map, t) => {
            const key = `${t.academic_session}-${t.programme}-${t.semester}`;
            const cur = map.get(key);
            if (!cur || t.version > cur.version) {
              map.set(key, t);
            }
            return map;
          }, new Map<string, Timetable>())
          .values(),
      );

  const olderDraftsForActive = activeTimetable
    ? timetables.filter(
        (t) =>
          t.id !== activeTimetable.id &&
          t.academic_session === activeTimetable.academic_session &&
          t.programme === activeTimetable.programme &&
          t.semester === activeTimetable.semester &&
          t.version < activeTimetable.version &&
          t.status !== 'published',
      )
    : [];

  const handleDeleteCurrent = async () => {
    if (!activeTimetable) return;
    if (!window.confirm(`Delete ${activeTimetable.programme_name} · ${activeTimetable.semester} (v${activeTimetable.version})?`)) {
      return;
    }
    setError(null);
    setActionMsg(null);
    try {
      await deleteTimetable(activeTimetable.id);
      setSelectedId('');
      setSearchParams({});
      setActionMsg(`Deleted v${activeTimetable.version}.`);
      await loadTimetables();
    } catch (err) {
      setError(extractApiError(err).message);
    }
  };

  const handleDeleteOlderDrafts = async () => {
    if (!activeTimetable || olderDraftsForActive.length === 0) return;
    if (
      !window.confirm(
        `Delete ${olderDraftsForActive.length} older draft version(s) of ${activeTimetable.programme_name} · ${activeTimetable.semester}?`,
      )
    ) {
      return;
    }
    setError(null);
    setActionMsg(null);
    try {
      await Promise.all(olderDraftsForActive.map((t) => deleteTimetable(t.id)));
      setActionMsg(`Deleted ${olderDraftsForActive.length} older version(s).`);
      await loadTimetables();
    } catch (err) {
      setError(extractApiError(err).message);
    }
  };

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
      <div>
        <h2 className="text-xl font-semibold text-slate-900">Timetable Viewer & Review</h2>
        <p className="text-sm text-slate-500">
          All generated timetables across departments are preserved and interconnected. Filter by School, Session, Programme, and Semester below.
        </p>
      </div>

      {/* Interconnected Timetable Finder Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label className="block text-xs font-medium text-slate-600">School (Optional)</label>
          <select
            value={schoolFilter}
            onChange={(e) => {
              setSchoolFilter(e.target.value);
              setProgrammeFilter('');
              setSemesterFilter('');
              setSelectedId('');
            }}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">All Schools</option>
            {filterOpts.schools.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600">Academic Session</label>
          <select
            value={sessionFilter}
            onChange={(e) => {
              setSessionFilter(e.target.value);
              setProgrammeFilter('');
              setSemesterFilter('');
              setSelectedId('');
            }}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">All Sessions</option>
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600">Programme</label>
          <select
            value={programmeFilter}
            onChange={(e) => {
              setProgrammeFilter(e.target.value);
              setSemesterFilter('');
              setSelectedId('');
            }}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">All Programmes</option>
            {filterOpts.programmes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600">Semester</label>
          <select
            value={semesterFilter}
            onChange={(e) => {
              setSemesterFilter(e.target.value);
              setSelectedId('');
            }}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">All Semesters</option>
            {filterOpts.semesters.map((sem) => (
              <option key={sem} value={sem}>
                {sem}
              </option>
            ))}
          </select>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2">
            <label className="block text-xs font-medium text-slate-600">
              Generated Timetables ({visibleTimetables.length})
            </label>
            <label className="inline-flex items-center gap-1 text-[11px] text-slate-500 cursor-pointer">
              <input
                type="checkbox"
                checked={showOlderVersions}
                onChange={(e) => setShowOlderVersions(e.target.checked)}
              />
              Show older
            </label>
          </div>
          <select
            value={selectedId}
            onChange={(e) => {
              setSelectedId(e.target.value);
              setSearchParams(e.target.value ? { timetable: e.target.value } : {});
              setEntityFilter('');
            }}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">Select Timetable...</option>
            {visibleTimetables.map((t) => (
              <option key={t.id} value={t.id}>
                {t.programme_name} · {t.semester} ({t.session_name}) — v{t.version} [{t.status}]
              </option>
            ))}
          </select>
        </div>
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
              {olderDraftsForActive.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleDeleteOlderDrafts()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Older ({olderDraftsForActive.length})
                </button>
              )}
              {activeTimetable.status !== 'published' && (
                <button
                  type="button"
                  onClick={() => void handleDeleteCurrent()}
                  title="Delete this timetable version"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              )}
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
                  ['section', 'Section-wise'],
                  ['faculty', 'Faculty-wise'],
                  ['classroom', 'Classroom-wise'],
                  ['all', 'All Combined'],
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

          {/* Clickable Section Selector Cards */}
          {viewMode === 'section' && sectionOptions.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {sectionOptions.map((sec) => {
                const active = String(sec.id) === entityFilter;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setEntityFilter(String(sec.id))}
                    className={`rounded-lg border px-3.5 py-2 text-left text-xs transition ${
                      active
                        ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/40'
                    }`}
                  >
                    <div className="font-semibold">Section {sec.name}</div>
                    {sec.branch && (
                      <div className={`text-[11px] ${active ? 'text-indigo-100' : 'text-slate-500'}`}>
                        {sec.branch}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Printable aSc-style Timetable Header */}
          <div className="rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>Session: {activeTimetable.session_name}</span>
              <span>
                Version {activeTimetable.version} · {activeTimetable.status}
              </span>
            </div>
            <h3 className="mt-1 text-center text-xl font-bold text-slate-900">
              {activeTimetable.programme_name} — {activeTimetable.semester}
              {activeSectionMeta
                ? ` — Section ${activeSectionMeta.name}${
                    activeSectionMeta.branch ? ` (${activeSectionMeta.branch})` : ''
                  }`
                : ''}
            </h3>
          </div>

          {loading ? (
            <LoadingState message="Loading timetable grid..." />
          ) : (
            <TimetableGrid
              slots={slots}
              entries={filteredEntries}
              dayFilter={dayFilter === '' ? null : Number(dayFilter)}
              showSectionLabel={viewMode !== 'section' || !entityFilter}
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


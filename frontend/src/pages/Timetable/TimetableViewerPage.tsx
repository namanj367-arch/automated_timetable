import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  FolderOpen,
  GraduationCap,
  History,
  Printer,
  ShieldCheck,
  Trash2,
  Undo2,
} from 'lucide-react';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { LoadingState } from '../../components/common/LoadingState';
import { Modal } from '../../components/common/Modal';
import { StatusBadge } from '../../components/common/StatusBadge';
import { TimetableGrid } from '../../components/timetable/TimetableGrid';
import { extractApiError } from '../../services/api';
import { fetchTimeSlots } from '../../services/masterService';
import {
  createTimetableEntry,
  deleteTimetable,
  deleteTimetableEntry,
  fetchSlotOptions,
  fetchTimetableEntries,
  fetchTimetableHistory,
  fetchTimetables,
  publishTimetable,
  updateTimetableEntry,
  type SlotOptionsResponse,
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
  const [selectedProgrammeId, setSelectedProgrammeId] = useState<string>('');
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [selectedId, setSelectedId] = useState<string>(searchParams.get('timetable') || '');
  const [programmeSearch, setProgrammeSearch] = useState('');
  const [showOlderVersions, setShowOlderVersions] = useState(false);

  const [entries, setEntries] = useState<TimetableEntry[]>([]);
  const [slots, setSlots] = useState<TimeSlot[]>([]);

  const [viewMode, setViewMode] = useState<ViewMode>('section');
  const [entityFilter, setEntityFilter] = useState('');
  const [dayFilter, setDayFilter] = useState<string>('');

  const [loadingList, setLoadingList] = useState(true);
  const [loadingGrid, setLoadingGrid] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [auditOpen, setAuditOpen] = useState(false);
  const [auditData, setAuditData] = useState<{
    change_logs: TimetableChangeLog[];
    generation_runs: TimetableGenerationRun[];
  } | null>(null);

  // Click-to-Assign / Edit / Remove modal state
  const [assignSlot, setAssignSlot] = useState<TimeSlot | null>(null);
  const [editingEntry, setEditingEntry] = useState<TimetableEntry | null>(null);
  const [slotOptions, setSlotOptions] = useState<SlotOptionsResponse | null>(null);
  const [assignSubjectId, setAssignSubjectId] = useState('');
  const [assignCustomSubject, setAssignCustomSubject] = useState('');
  const [assignFacultyId, setAssignFacultyId] = useState('');
  const [assignRoomId, setAssignRoomId] = useState('');
  const [assignType, setAssignType] = useState<'theory' | 'practical' | 'tutorial'>('theory');
  const [assignLoading, setAssignLoading] = useState(false);
  const [assignSaving, setAssignSaving] = useState(false);
  const [assignRemoving, setAssignRemoving] = useState(false);
  const [lastAssignedEntryId, setLastAssignedEntryId] = useState<number | null>(null);

  const loadTimetables = useCallback(async () => {
    setLoadingList(true);
    try {
      const all: Timetable[] = [];
      let pageNum = 1;
      while (pageNum <= 25) {
        const res = await fetchTimetables({ page: pageNum });
        all.push(...res.results);
        if (!res.next) break;
        pageNum += 1;
      }
      setTimetables(all);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    void loadTimetables();
  }, [loadTimetables]);

  // Sync breadcrumb state if user arrives via /timetables?timetable=<id>
  useEffect(() => {
    const paramId = searchParams.get('timetable');
    if (paramId && timetables.length > 0) {
      const found = timetables.find((t) => String(t.id) === paramId);
      if (found) {
        setSelectedId(String(found.id));
        setSelectedProgrammeId(String(found.programme));
        setSelectedSessionId(String(found.academic_session));
      }
    }
  }, [searchParams, timetables]);

  const activeTimetable = timetables.find((t) => String(t.id) === selectedId) || null;

  const loadEntriesAndSlots = useCallback(async () => {
    if (!activeTimetable) {
      setEntries([]);
      setSlots([]);
      setLoadingGrid(false);
      return;
    }
    setLoadingGrid(true);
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
      setLoadingGrid(false);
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

  const openAuditLog = async () => {
    if (!activeTimetable) return;
    setError(null);
    try {
      const data = await fetchTimetableHistory(activeTimetable.id);
      setAuditData(data);
      setAuditOpen(true);
    } catch (err) {
      setError(extractApiError(err).message);
    }
  };

  const openAssignModal = async (slot: TimeSlot) => {
    if (!activeTimetable || !entityFilter) return;
    setEditingEntry(null);
    setAssignSlot(slot);
    setSlotOptions(null);
    setAssignSubjectId('');
    setAssignCustomSubject('');
    setAssignFacultyId('');
    setAssignRoomId('');
    setAssignType('theory');
    setAssignLoading(true);
    setError(null);
    try {
      const opts = await fetchSlotOptions(activeTimetable.id, slot.id, Number(entityFilter));
      setSlotOptions(opts);
      if (opts.free_classrooms.length > 0) {
        setAssignRoomId(String(opts.free_classrooms[0].id));
      }
    } catch (err) {
      setError(extractApiError(err).message);
      setAssignSlot(null);
    } finally {
      setAssignLoading(false);
    }
  };

  const openEditModal = async (entry: TimetableEntry) => {
    if (!activeTimetable) return;
    const matchedSlot = slots.find((s) => s.id === entry.time_slot) || {
      id: entry.time_slot,
      configuration: activeTimetable.configuration,
      day_of_week: entry.day_of_week,
      day_name: entry.day_name,
      slot_number: entry.slot_number,
      start_time: entry.start_time,
      end_time: entry.end_time,
      is_lunch_break: false,
      is_active: true,
    };
    setEditingEntry(entry);
    setAssignSlot(matchedSlot);
    setSlotOptions(null);
    setAssignSubjectId(String(entry.subject));
    setAssignCustomSubject('');
    setAssignFacultyId(String(entry.faculty));
    setAssignRoomId(String(entry.classroom));
    setAssignType(entry.session_type);
    setAssignLoading(true);
    setError(null);
    try {
      const opts = await fetchSlotOptions(activeTimetable.id, entry.time_slot, entry.section);
      // Ensure the currently assigned subject, faculty, and room stay selectable
      const hasFaculty = opts.free_faculty.some((f) => f.id === entry.faculty);
      const hasRoom = opts.free_classrooms.some((r) => r.id === entry.classroom);
      const hasSubject = opts.subjects.some((s) => s.id === entry.subject);
      setSlotOptions({
        subjects: hasSubject
          ? opts.subjects
          : [
              {
                id: entry.subject,
                subject_code: entry.subject_code,
                subject_name: entry.subject_name,
                subject_type: 'Current',
                mapped_faculty_id: entry.faculty,
                mapped_faculty_name: entry.faculty_name,
                mapped_faculty_is_free: true,
              },
              ...opts.subjects,
            ],
        free_faculty: hasFaculty
          ? opts.free_faculty
          : [{ id: entry.faculty, name: `${entry.faculty_name} (Current)`, kind: '' }, ...opts.free_faculty],
        free_classrooms: hasRoom
          ? opts.free_classrooms
          : [
              {
                id: entry.classroom,
                name: `${entry.classroom_name} (Current)`,
                room_type: entry.classroom_type,
                capacity: 0,
              },
              ...opts.free_classrooms,
            ],
      });
    } catch (err) {
      setError(extractApiError(err).message);
      setAssignSlot(null);
      setEditingEntry(null);
    } finally {
      setAssignLoading(false);
    }
  };

  const handleAssignSubmit = async () => {
    const isCustom = assignSubjectId === '__CUSTOM__';
    if (
      !activeTimetable ||
      !assignSlot ||
      (!editingEntry && !entityFilter) ||
      (!isCustom && !assignSubjectId) ||
      (isCustom && !assignCustomSubject.trim()) ||
      !assignFacultyId ||
      !assignRoomId
    ) {
      setError('Select or enter a Subject, Free Faculty, and Free Room.');
      return;
    }
    setAssignSaving(true);
    setError(null);
    setActionMsg(null);
    try {
      if (editingEntry) {
        await updateTimetableEntry(editingEntry.id, {
          subject: isCustom ? undefined : Number(assignSubjectId),
          custom_subject: isCustom ? assignCustomSubject.trim() : undefined,
          faculty: Number(assignFacultyId),
          classroom: Number(assignRoomId),
          session_type: assignType,
        });
        setLastAssignedEntryId(null);
        setActionMsg('Updated class assignment.');
      } else {
        const created = await createTimetableEntry({
          timetable: activeTimetable.id,
          section: Number(entityFilter),
          subject: isCustom ? undefined : Number(assignSubjectId),
          custom_subject: isCustom ? assignCustomSubject.trim() : undefined,
          faculty: Number(assignFacultyId),
          classroom: Number(assignRoomId),
          time_slot: assignSlot.id,
          session_type: assignType,
        });
        setLastAssignedEntryId(created.id);
        setActionMsg('Assigned class to free slot.');
      }
      setAssignSlot(null);
      setEditingEntry(null);
      await loadTimetables();
      await loadEntriesAndSlots();
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setAssignSaving(false);
    }
  };

  const handleRemoveEntry = async () => {
    if (!editingEntry) return;
    const isBlock = Boolean(editingEntry.is_practical_block && editingEntry.block_group_id);
    const label = isBlock
      ? `Remove the entire practical block for ${editingEntry.subject_name} (${editingEntry.subject_code})?`
      : `Remove ${editingEntry.subject_name} (${editingEntry.subject_code}) from this slot?`;
    if (!window.confirm(label)) return;

    setAssignRemoving(true);
    setError(null);
    setActionMsg(null);
    try {
      await deleteTimetableEntry(editingEntry.id, isBlock);
      if (lastAssignedEntryId === editingEntry.id) {
        setLastAssignedEntryId(null);
      }
      setAssignSlot(null);
      setEditingEntry(null);
      setActionMsg(isBlock ? 'Removed practical block from timetable.' : 'Removed class assignment from slot.');
      await loadTimetables();
      await loadEntriesAndSlots();
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setAssignRemoving(false);
    }
  };

  const handleUndoLastAssign = async () => {
    if (!lastAssignedEntryId) return;
    setError(null);
    try {
      await deleteTimetableEntry(lastAssignedEntryId);
      setLastAssignedEntryId(null);
      setActionMsg('Undid last class assignment.');
      await loadTimetables();
      await loadEntriesAndSlots();
    } catch (err) {
      setError(extractApiError(err).message);
    }
  };

  // Level 1: Group timetables by Programme
  const programmeCards = Array.from(
    timetables
      .reduce((map, t) => {
        const existing = map.get(t.programme);
        if (!existing) {
          map.set(t.programme, {
            id: t.programme,
            name: t.programme_name,
            sessions: new Set([t.academic_session]),
            semesters: new Set([`${t.academic_session}-${t.semester}`]),
          });
        } else {
          existing.sessions.add(t.academic_session);
          existing.semesters.add(`${t.academic_session}-${t.semester}`);
        }
        return map;
      }, new Map<number, { id: number; name: string; sessions: Set<number>; semesters: Set<string> }>())
      .values(),
  )
    .filter((p) => !programmeSearch.trim() || p.name.toLowerCase().includes(programmeSearch.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name));

  // Level 2: Sessions for selected Programme
  const programmeTimetables = timetables.filter(
    (t) => String(t.programme) === selectedProgrammeId,
  );
  const selectedProgrammeName = programmeTimetables[0]?.programme_name || '';

  const sessionCards = Array.from(
    programmeTimetables
      .reduce((map, t) => {
        const existing = map.get(t.academic_session);
        if (!existing) {
          map.set(t.academic_session, {
            id: t.academic_session,
            name: t.session_name,
            semesters: new Set([t.semester]),
            latestStatus: t.status,
          });
        } else {
          existing.semesters.add(t.semester);
        }
        return map;
      }, new Map<number, { id: number; name: string; semesters: Set<string>; latestStatus: string }>())
      .values(),
  ).sort((a, b) => a.name.localeCompare(b.name));

  // Level 3: Semesters (latest version per semester) for selected Programme + Session
  const sessionTimetables = programmeTimetables.filter(
    (t) => String(t.academic_session) === selectedSessionId,
  );
  const selectedSessionName = sessionTimetables[0]?.session_name || '';

  const semesterCards = Array.from(
    sessionTimetables
      .reduce((map, t) => {
        const existing = map.get(t.semester);
        if (!existing || t.version > existing.version) {
          map.set(t.semester, t);
        }
        return map;
      }, new Map<string, Timetable>())
      .values(),
  ).sort((a, b) => a.semester.localeCompare(b.semester));

  // Level 4: Versions for active (Programme, Session, Semester)
  const versionsForActiveSemester = activeTimetable
    ? sessionTimetables
        .filter((t) => t.semester === activeTimetable.semester)
        .sort((a, b) => b.version - a.version)
    : [];

  const visibleVersions = showOlderVersions
    ? versionsForActiveSemester
    : versionsForActiveSemester.slice(0, 1);

  const handleDeleteCurrent = async () => {
    if (!activeTimetable) return;
    if (
      !window.confirm(
        `Delete ${activeTimetable.programme_name} · ${activeTimetable.semester} (v${activeTimetable.version})?`,
      )
    ) {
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

  const goBack = () => {
    setError(null);
    setActionMsg(null);
    if (activeTimetable) {
      setSelectedId('');
      setSearchParams({});
      setEntityFilter('');
    } else if (selectedSessionId) {
      setSelectedSessionId('');
    } else if (selectedProgrammeId) {
      setSelectedProgrammeId('');
    }
  };

  return (
    <div className="space-y-5 print:space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Timetable Viewer & Review</h2>
          <p className="text-sm text-slate-500">
            Browse generated timetables by Programme → Session → Semester, then inspect section schedules.
          </p>
        </div>

        {(selectedProgrammeId || selectedSessionId || activeTimetable) && (
          <button
            type="button"
            onClick={goBack}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>
        )}
      </div>

      {/* Breadcrumb Navigation */}
      <nav className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 print:hidden">
        <button
          type="button"
          onClick={() => {
            setSelectedProgrammeId('');
            setSelectedSessionId('');
            setSelectedId('');
            setSearchParams({});
            setEntityFilter('');
          }}
          className={`font-medium hover:text-indigo-600 ${
            !selectedProgrammeId ? 'text-slate-900' : ''
          }`}
        >
          Programmes
        </button>
        {selectedProgrammeId && (
          <>
            <ChevronRight className="h-3.5 w-3.5" />
            <button
              type="button"
              onClick={() => {
                setSelectedSessionId('');
                setSelectedId('');
                setSearchParams({});
                setEntityFilter('');
              }}
              className={`font-medium hover:text-indigo-600 ${
                !selectedSessionId ? 'text-slate-900' : ''
              }`}
            >
              {selectedProgrammeName || 'Programme'}
            </button>
          </>
        )}
        {selectedSessionId && (
          <>
            <ChevronRight className="h-3.5 w-3.5" />
            <button
              type="button"
              onClick={() => {
                setSelectedId('');
                setSearchParams({});
                setEntityFilter('');
              }}
              className={`font-medium hover:text-indigo-600 ${
                !activeTimetable ? 'text-slate-900' : ''
              }`}
            >
              {selectedSessionName || 'Session'}
            </button>
          </>
        )}
        {activeTimetable && (
          <>
            <ChevronRight className="h-3.5 w-3.5" />
            <span className="font-semibold text-slate-900">{activeTimetable.semester}</span>
          </>
        )}
      </nav>

      {error && <ErrorBanner message={error} />}
      {actionMsg && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 print:hidden">
          <span>{actionMsg}</span>
          {lastAssignedEntryId !== null && (
            <button
              type="button"
              onClick={() => void handleUndoLastAssign()}
              className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Undo
            </button>
          )}
        </div>
      )}

      {loadingList ? (
        <LoadingState message="Loading generated timetables..." />
      ) : timetables.length === 0 ? (
        <EmptyState
          title="No timetables generated yet"
          description="Generate a timetable from the Generate Timetable page first."
        />
      ) : !selectedProgrammeId ? (
        /* LEVEL 1: PROGRAMME CARDS */
        <div className="space-y-4">
          <input
            type="search"
            value={programmeSearch}
            onChange={(e) => setProgrammeSearch(e.target.value)}
            placeholder="Search programme..."
            className="w-full sm:w-72 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          {programmeCards.length === 0 ? (
            <EmptyState
              title="No matching programmes"
              description="Try clearing your search filter."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {programmeCards.map((prog) => (
                <button
                  key={prog.id}
                  type="button"
                  onClick={() => {
                    setSelectedProgrammeId(String(prog.id));
                    setSelectedSessionId('');
                    setSelectedId('');
                  }}
                  className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-indigo-400 hover:shadow-md"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                      <GraduationCap className="h-5 w-5" />
                    </div>
                    <ChevronRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-indigo-600" />
                  </div>
                  <div className="mt-4">
                    <h3 className="text-base font-semibold text-slate-900">{prog.name}</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      {prog.sessions.size} {prog.sessions.size === 1 ? 'Session' : 'Sessions'} ·{' '}
                      {prog.semesters.size}{' '}
                      {prog.semesters.size === 1 ? 'Semester' : 'Semesters'} generated
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : !selectedSessionId ? (
        /* LEVEL 2: SESSION CARDS */
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {sessionCards.map((sess) => (
            <button
              key={sess.id}
              type="button"
              onClick={() => {
                setSelectedSessionId(String(sess.id));
                setSelectedId('');
              }}
              className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-indigo-400 hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
                  <CalendarDays className="h-5 w-5" />
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-indigo-600" />
              </div>
              <div className="mt-4">
                <h3 className="text-base font-semibold text-slate-900">{sess.name}</h3>
                <p className="mt-1 text-xs text-slate-500">
                  {sess.semesters.size} {sess.semesters.size === 1 ? 'Semester' : 'Semesters'}:{' '}
                  {Array.from(sess.semesters).sort().join(', ')}
                </p>
              </div>
            </button>
          ))}
        </div>
      ) : !activeTimetable ? (
        /* LEVEL 3: SEMESTER CARDS */
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {semesterCards.map((tt) => (
            <button
              key={tt.id}
              type="button"
              onClick={() => {
                setSelectedId(String(tt.id));
                setSearchParams({ timetable: String(tt.id) });
                setEntityFilter('');
              }}
              className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-indigo-400 hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                  <FolderOpen className="h-5 w-5" />
                </div>
                <StatusBadge status={tt.status} />
              </div>
              <div className="mt-4 space-y-1.5">
                <h3 className="text-base font-semibold text-slate-900">{tt.semester}</h3>
                <p className="text-xs text-slate-500">
                  Latest: v{tt.version} · {tt.entry_count} scheduled periods
                </p>
                <p
                  className={`text-xs font-medium ${
                    tt.is_valid ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {tt.is_valid ? 'Valid (0 Clashes)' : 'Has conflicts — click to inspect'}
                </p>
              </div>
            </button>
          ))}
        </div>
      ) : (
        /* LEVEL 4: TIMETABLE GRID & SECTION VIEW */
        <>
          {/* Workflow & Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm print:hidden">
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
              <select
                value={selectedId}
                onChange={(e) => {
                  setSelectedId(e.target.value);
                  setSearchParams(e.target.value ? { timetable: e.target.value } : {});
                  setEntityFilter('');
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
              >
                {visibleVersions.map((t) => (
                  <option key={t.id} value={t.id}>
                    v{t.version} [{t.status}] · {t.entry_count} entries
                  </option>
                ))}
              </select>
              {versionsForActiveSemester.length > 1 && (
                <label className="inline-flex items-center gap-1 text-[11px] text-slate-500 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showOlderVersions}
                    onChange={(e) => setShowOlderVersions(e.target.checked)}
                  />
                  Show older ({versionsForActiveSemester.length - 1})
                </label>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Printer className="h-3.5 w-3.5" />
                Print / PDF
              </button>
              <button
                type="button"
                onClick={() => void openAuditLog()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <History className="h-3.5 w-3.5" />
                Audit Log
              </button>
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
              {activeTimetable.status !== 'published' && (
                <button
                  type="button"
                  onClick={() => void handleDeleteCurrent()}
                  title="Delete this timetable version"
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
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
          <div className="flex flex-wrap items-center gap-3 print:hidden">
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
            <div className="flex flex-wrap gap-2 print:hidden">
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
          <div className="rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm print:border-0 print:px-1 print:py-1 print:shadow-none">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>Session: {activeTimetable.session_name}</span>
              <span>
                Version {activeTimetable.version} · {activeTimetable.status}
              </span>
            </div>
            <h3 className="mt-1 text-center text-xl font-bold text-slate-900 print:mt-0.5 print:text-base">
              {activeTimetable.programme_name} — {activeTimetable.semester}
              {activeSectionMeta
                ? ` — Section ${activeSectionMeta.name}${
                    activeSectionMeta.branch ? ` (${activeSectionMeta.branch})` : ''
                  }`
                : ''}
            </h3>
          </div>

          {loadingGrid ? (
            <LoadingState message="Loading timetable grid..." />
          ) : (
            <TimetableGrid
              slots={slots}
              entries={filteredEntries}
              dayFilter={dayFilter === '' ? null : Number(dayFilter)}
              showSectionLabel={viewMode !== 'section' || !entityFilter}
              onEmptyCellClick={
                viewMode === 'section' && entityFilter && activeTimetable.status !== 'published'
                  ? (slot) => void openAssignModal(slot)
                  : undefined
              }
              onEntryClick={
                viewMode === 'section' && entityFilter && activeTimetable.status !== 'published'
                  ? (entry) => void openEditModal(entry)
                  : undefined
              }
            />
          )}
        </>
      )}

      <Modal
        open={assignSlot !== null}
        title={
          assignSlot && activeSectionMeta
            ? `${editingEntry ? 'Edit / Remove Class' : 'Assign Class'} — Section ${activeSectionMeta.name} · ${assignSlot.day_name} P${assignSlot.slot_number} (${assignSlot.start_time.slice(0, 5)}–${assignSlot.end_time.slice(0, 5)})`
            : editingEntry
              ? 'Edit / Remove Class'
              : 'Assign Class to Free Slot'
        }
        onClose={() => {
          setAssignSlot(null);
          setEditingEntry(null);
        }}
      >
        {assignLoading ? (
          <LoadingState message="Checking free faculty & rooms..." />
        ) : slotOptions ? (
          <div className="space-y-4 text-xs">
            <div>
              <label className="block font-medium text-slate-700">Subject</label>
              <select
                value={assignSubjectId}
                onChange={(e) => {
                  const val = e.target.value;
                  setAssignSubjectId(val);
                  const chosen = slotOptions.subjects.find((s) => String(s.id) === val);
                  if (chosen) {
                    if (chosen.mapped_faculty_is_free) {
                      setAssignFacultyId(String(chosen.mapped_faculty_id));
                    } else {
                      setAssignFacultyId('');
                    }
                    if (chosen.subject_type.toLowerCase().includes('practical')) {
                      setAssignType('practical');
                    } else {
                      setAssignType('theory');
                    }
                  }
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Select Subject...</option>
                <option value="__CUSTOM__">+ Write Custom Subject (Library, Workshop, etc.)</option>
                {slotOptions.subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.subject_code} — {sub.subject_name} (Mapped: {sub.mapped_faculty_name}
                    {sub.mapped_faculty_is_free ? ' · Free' : ' · Busy'})
                  </option>
                ))}
              </select>
            </div>

            {assignSubjectId === '__CUSTOM__' && (
              <div>
                <label className="block font-medium text-slate-700">Custom Subject Name</label>
                <input
                  type="text"
                  value={assignCustomSubject}
                  onChange={(e) => setAssignCustomSubject(e.target.value)}
                  placeholder="e.g. Library, Workshop, Mentoring, Sports..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            )}

            <div>
              <label className="block font-medium text-slate-700">
                Free Faculty at This Slot ({slotOptions.free_faculty.length} available)
              </label>
              <select
                value={assignFacultyId}
                onChange={(e) => setAssignFacultyId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Select Free Faculty...</option>
                {slotOptions.free_faculty.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                    {f.kind ? ` (${f.kind})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700">
                  Free Room / Lab ({slotOptions.free_classrooms.length} available)
                </label>
                <select
                  value={assignRoomId}
                  onChange={(e) => setAssignRoomId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Select Free Room...</option>
                  {slotOptions.free_classrooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.room_type}, cap {r.capacity})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700">Session Type</label>
                <select
                  value={assignType}
                  onChange={(e) =>
                    setAssignType(e.target.value as 'theory' | 'practical' | 'tutorial')
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="theory">Theory</option>
                  <option value="practical">Practical</option>
                  <option value="tutorial">Tutorial</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div>
                {editingEntry && (
                  <button
                    type="button"
                    disabled={assignRemoving || assignSaving}
                    onClick={() => void handleRemoveEntry()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-sm font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" />
                    {assignRemoving
                      ? 'Removing...'
                      : editingEntry.is_practical_block && editingEntry.block_group_id
                        ? 'Remove Block'
                        : 'Remove Class'}
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAssignSlot(null);
                    setEditingEntry(null);
                  }}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    assignSaving ||
                    assignRemoving ||
                    (assignSubjectId === '__CUSTOM__' ? !assignCustomSubject.trim() : !assignSubjectId) ||
                    !assignFacultyId ||
                    !assignRoomId
                  }
                  onClick={() => void handleAssignSubmit()}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {assignSaving ? 'Saving...' : editingEntry ? 'Save Changes' : 'Assign & Save'}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={auditOpen}
        title="Timetable Audit Log"
        onClose={() => setAuditOpen(false)}
      >
        {auditData && (
          <div className="space-y-4 text-xs">
            <div>
              <h4 className="font-semibold text-slate-900">Generation Runs</h4>
              {auditData.generation_runs.length === 0 ? (
                <p className="mt-1 text-slate-400">No generation runs recorded.</p>
              ) : (
                <div className="mt-2 space-y-1.5">
                  {auditData.generation_runs.map((run) => (
                    <div key={run.id} className="rounded-lg bg-slate-50 p-2.5">
                      <span className="font-semibold uppercase">{run.status}</span> ·{' '}
                      {run.scheduled_sessions}/{run.total_required_sessions} sessions · Clashes:{' '}
                      {run.clash_count}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div>
              <h4 className="font-semibold text-slate-900">Audit Trail</h4>
              {auditData.change_logs.length === 0 ? (
                <p className="mt-1 text-slate-400">No audit entries recorded yet.</p>
              ) : (
                <div className="mt-2 space-y-1.5">
                  {auditData.change_logs.map((log) => (
                    <div key={log.id} className="rounded-lg bg-slate-50 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold uppercase text-slate-900">{log.action}</span>
                        <span className="text-[11px] text-slate-400">
                          {new Date(log.created_at).toLocaleString()}
                        </span>
                      </div>
                      <p className="mt-0.5 text-slate-600">
                        By {log.actor_username || 'System'} — {log.description}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Clock, Play, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { LoadingState } from '../../components/common/LoadingState';
import { StatusBadge } from '../../components/common/StatusBadge';
import { extractApiError } from '../../services/api';
import {
  bulkSaveSectionRooms,
  createCombinedClass,
  createFacultyAvailability,
  createRoomAvailability,
  deleteCombinedClass,
  deleteFacultyAvailability,
  deleteRoomAvailability,
  deleteTimeSlot,
  fetchAcademicSessions,
  fetchClassrooms,
  fetchCombinedClassCandidates,
  fetchCombinedClasses,
  fetchConfigurations,
  fetchFaculty,
  fetchFacultyAvailabilities,
  fetchFilterOptions,
  fetchRoomAvailabilities,
  fetchSectionRoomScope,
  fetchSubjectRequirements,
  fetchTimeSlots,
  generateTimeSlots,
  initializeSubjectRequirements,
  resetSubjectRequirements,
  updateSubjectRequirement,
  updateTimeSlot,
} from '../../services/masterService';
import type {
  AcademicSession,
  Classroom,
  CombinedClassCandidate,
  CombinedClassGroup,
  DynamicFilterOptions,
  Faculty,
  FacultyAvailability,
  RoomAvailability,
  SectionRoomScopeItem,
  SubjectRequirement,
  TimeSlot,
  TimetableConfiguration,
} from '../../types/api';

type SubTab = 'slots' | 'requirements' | 'combined' | 'availability' | 'section-rooms';

export function TimeSlotsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [subTab, setSubTab] = useState<SubTab>('slots');

  const [configs, setConfigs] = useState<TimetableConfiguration[]>([]);
  const [configId, setConfigId] = useState<string>(searchParams.get('configuration') || '');
  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [dayStart, setDayStart] = useState('09:20');
  const [dayEnd, setDayEnd] = useState('17:00');
  const [overwrite, setOverwrite] = useState(false);

  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [filterOpts, setFilterOpts] = useState<DynamicFilterOptions>({
    schools: [],
    programmes: [],
    branches: [],
    sessions: [],
    semesters: [],
  });
  const [reqSchoolId, setReqSchoolId] = useState('');
  const [reqSessionId, setReqSessionId] = useState('');
  const [reqProgrammeId, setReqProgrammeId] = useState('');
  const [reqBranchId, setReqBranchId] = useState('');
  const [reqSemester, setReqSemester] = useState('');
  const [requirements, setRequirements] = useState<SubjectRequirement[]>([]);
  const [dirtyReqIds, setDirtyReqIds] = useState<Set<number>>(new Set());
  const [savingReqs, setSavingReqs] = useState(false);

  const [sectionRooms, setSectionRooms] = useState<SectionRoomScopeItem[]>([]);
  const [dirtySectionIds, setDirtySectionIds] = useState<Set<number>>(new Set());
  const [savingSectionRooms, setSavingSectionRooms] = useState(false);

  const [facultyList, setFacultyList] = useState<Faculty[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [facAvail, setFacAvail] = useState<FacultyAvailability[]>([]);
  const [roomAvail, setRoomAvail] = useState<RoomAvailability[]>([]);
  const [availFacultyId, setAvailFacultyId] = useState('');
  const [availRoomId, setAvailRoomId] = useState('');
  const [availSessionId, setAvailSessionId] = useState('');
  const [availDay, setAvailDay] = useState('0');
  const [availSlotId, setAvailSlotId] = useState('');
  const [availReason, setAvailReason] = useState('');

  // Combined Classes state (dynamically connected to Subject & FacultyMapping)
  const [combSchoolId, setCombSchoolId] = useState('');
  const [combSessionId, setCombSessionId] = useState('');
  const [combProgrammeId, setCombProgrammeId] = useState('');
  const [combBranchId, setCombBranchId] = useState('');
  const [combSemester, setCombSemester] = useState('');
  const [combSearch, setCombSearch] = useState('');
  const [combFilterOpts, setCombFilterOpts] = useState<DynamicFilterOptions>({
    schools: [],
    programmes: [],
    branches: [],
    sessions: [],
    semesters: [],
  });
  const [combCandidates, setCombCandidates] = useState<CombinedClassCandidate[]>([]);
  const [combSelections, setCombSelections] = useState<Record<string, number[]>>({});
  const [combinedGroups, setCombinedGroups] = useState<CombinedClassGroup[]>([]);

  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetchConfigurations(),
      fetchAcademicSessions(),
      fetchFaculty({ page: 1 }),
      fetchClassrooms({ page: 1, page_size: 500 }),
    ])
      .then(([cfgRes, sessRes, facRes, roomRes]) => {
        setConfigs(cfgRes.results);
        if (!configId && cfgRes.results.length > 0) {
          const def = cfgRes.results.find((c) => c.is_default) || cfgRes.results[0];
          setConfigId(String(def.id));
        }
        setSessions(sessRes.results);
        setFacultyList(facRes.results);
        setClassrooms(roomRes.results);
      })
      .catch((err) => setError(extractApiError(err).message));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const loadSlots = useCallback(async () => {
    if (!configId) {
      setSlots([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetchTimeSlots({ configuration: configId, page: 1 });
      setSlots(res.results);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [configId]);

  useEffect(() => {
    const activeSchoolId = subTab === 'requirements' ? reqSchoolId : subTab === 'combined' ? combSchoolId : '';
    if (!activeSchoolId) return;
    const match = configs.find((c) => String(c.school) === activeSchoolId);
    if (match && String(match.id) !== configId) {
      setConfigId(String(match.id));
      setSearchParams({ configuration: String(match.id) });
    }
  }, [subTab, reqSchoolId, combSchoolId, configs, configId, setSearchParams]);

  useEffect(() => {
    void loadSlots();
  }, [loadSlots]);

  useEffect(() => {
    fetchFilterOptions({
      school: reqSchoolId || undefined,
      programme: reqProgrammeId || undefined,
      branch: reqBranchId || undefined,
      academic_session: reqSessionId || undefined,
    })
      .then(setFilterOpts)
      .catch(() => { });
  }, [reqSchoolId, reqProgrammeId, reqBranchId, reqSessionId]);

  const loadRequirements = useCallback(async () => {
    try {
      const res = await fetchSubjectRequirements({
        academic_session: reqSessionId || undefined,
        programme: reqProgrammeId || undefined,
        branch: reqBranchId || undefined,
        semester: reqSemester || undefined,
      });
      setRequirements(res.results);
      setDirtyReqIds(new Set());
    } catch (err) {
      setError(extractApiError(err).message);
    }
  }, [reqSessionId, reqProgrammeId, reqBranchId, reqSemester]);

  const loadAvailabilities = useCallback(async () => {
    try {
      const [fRes, rRes] = await Promise.all([
        fetchFacultyAvailabilities({ academic_session: availSessionId || undefined }),
        fetchRoomAvailabilities({ academic_session: availSessionId || undefined }),
      ]);
      setFacAvail(fRes.results);
      setRoomAvail(rRes.results);
    } catch (err) {
      setError(extractApiError(err).message);
    }
  }, [availSessionId]);

  useEffect(() => {
    fetchFilterOptions({
      school: combSchoolId || undefined,
      programme: combProgrammeId || undefined,
      branch: combBranchId || undefined,
      academic_session: combSessionId || undefined,
    })
      .then(setCombFilterOpts)
      .catch(() => { });
  }, [combSchoolId, combProgrammeId, combBranchId, combSessionId]);

  const loadCombinedData = useCallback(async () => {
    try {
      const [grpRes, candRes] = await Promise.all([
        fetchCombinedClasses({
          academic_session: combSessionId || undefined,
          programme: combProgrammeId || undefined,
          semester: combSemester || undefined,
        }),
        fetchCombinedClassCandidates({
          academic_session: combSessionId || undefined,
          programme: combProgrammeId || undefined,
          semester: combSemester || undefined,
        }),
      ]);
      setCombinedGroups(grpRes.results);
      setCombCandidates(candRes.results);
    } catch (err) {
      setError(extractApiError(err).message);
    }
  }, [combSessionId, combProgrammeId, combSemester]);

  const loadSectionRooms = useCallback(async () => {
    if (!reqSessionId || !reqProgrammeId || !reqSemester) {
      setSectionRooms([]);
      return;
    }
    try {
      const res = await fetchSectionRoomScope({
        academic_session: reqSessionId,
        programme: reqProgrammeId,
        semester: reqSemester,
        branch: reqBranchId || undefined,
      });
      setSectionRooms(res.results);
      setDirtySectionIds(new Set());
    } catch (err) {
      setError(extractApiError(err).message);
    }
  }, [reqSessionId, reqProgrammeId, reqBranchId, reqSemester]);

  useEffect(() => {
    if (subTab === 'requirements') void loadRequirements();
    if (subTab === 'section-rooms') void loadSectionRooms();
    if (subTab === 'combined') void loadCombinedData();
    if (subTab === 'availability') void loadAvailabilities();
  }, [subTab, loadRequirements, loadSectionRooms, loadCombinedData, loadAvailabilities]);

  const activeConfig = configs.find((c) => String(c.id) === configId) || null;

  useEffect(() => {
    if (activeConfig) {
      setDayStart(activeConfig.day_start_time.slice(0, 5));
      setDayEnd(activeConfig.day_end_time.slice(0, 5));
    }
  }, [activeConfig]);

  const handleGenerateSlots = async () => {
    if (!configId) return;
    setGenerating(true);
    setError(null);
    setMessage(null);
    try {
      const res = await generateTimeSlots(Number(configId), {
        day_start: dayStart,
        day_end: dayEnd,
        overwrite,
      });
      setMessage(`Generated ${res.count} time slots for "${activeConfig?.name}".`);
      await loadSlots();
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleSlot = async (slot: TimeSlot) => {
    try {
      await updateTimeSlot(slot.id, { is_active: !slot.is_active });
      await loadSlots();
    } catch (err) {
      setError(extractApiError(err).message);
    }
  };

  const handleDeleteSlot = async (slot: TimeSlot) => {
    try {
      await deleteTimeSlot(slot.id);
      await loadSlots();
    } catch (err) {
      setError(extractApiError(err).message);
    }
  };

  const handleInitializeRequirements = async () => {
    if (!reqSessionId || !reqProgrammeId || !reqSemester) {
      setError('Select Academic Session, Programme, and Semester to initialize requirements.');
      return;
    }
    setError(null);
    setMessage(null);
    try {
      const res = await initializeSubjectRequirements({
        academic_session: Number(reqSessionId),
        programme: Number(reqProgrammeId),
        semester: reqSemester,
        branch: reqBranchId ? Number(reqBranchId) : undefined,
      });
      setMessage(`Initialized ${res.count} subject requirement records from Faculty Mappings.`);
      await loadRequirements();
    } catch (err) {
      setError(extractApiError(err).message);
    }
  };

  const handleReqFieldChange = (
    req: SubjectRequirement,
    field: 'theory_periods_per_week' | 'practical_sessions_per_week' | 'requires_lab',
    value: number | boolean,
  ) => {
    setRequirements((prev) =>
      prev.map((item) => (item.id === req.id ? { ...item, [field]: value } : item)),
    );
    setDirtyReqIds((prev) => {
      const next = new Set(prev);
      next.add(req.id);
      return next;
    });
  };

  const handleSaveRequirements = async () => {
    const toSave = requirements.filter((r) => dirtyReqIds.has(r.id));
    if (toSave.length === 0) return;
    setSavingReqs(true);
    setError(null);
    setMessage(null);
    try {
      await Promise.all(
        toSave.map((r) =>
          updateSubjectRequirement(r.id, {
            theory_periods_per_week: r.theory_periods_per_week,
            practical_sessions_per_week: r.practical_sessions_per_week,
            requires_lab: r.requires_lab,
            is_admin_override: true,
          }),
        ),
      );
      setMessage(`Saved ${toSave.length} subject requirement change(s).`);
      await loadRequirements();
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setSavingReqs(false);
    }
  };

  const handleResetRequirements = async () => {
    if (!reqSessionId || !reqProgrammeId || !reqSemester) {
      setError('Select Academic Session, Programme, and Semester to reset requirements.');
      return;
    }
    if (!window.confirm('Reset subject requirements for this filter back to API defaults?')) {
      return;
    }
    setError(null);
    setMessage(null);
    try {
      const res = await resetSubjectRequirements({
        academic_session: Number(reqSessionId),
        programme: Number(reqProgrammeId),
        semester: reqSemester,
        branch: reqBranchId ? Number(reqBranchId) : undefined,
      });
      setMessage(`Reset ${res.count} subject requirement(s) to API defaults.`);
      await loadRequirements();
    } catch (err) {
      setError(extractApiError(err).message);
    }
  };

  const handleAddFacultyUnavail = async () => {
    if (!availFacultyId || !availSessionId) {
      setError('Select Faculty and Academic Session.');
      return;
    }
    setError(null);
    try {
      await createFacultyAvailability({
        faculty: Number(availFacultyId),
        academic_session: Number(availSessionId),
        day_of_week: Number(availDay),
        time_slot: availSlotId ? Number(availSlotId) : null,
        is_available: false,
        reason: availReason || 'Unavailable',
      });
      setAvailReason('');
      await loadAvailabilities();
    } catch (err) {
      setError(extractApiError(err).message);
    }
  };

  const handleAddRoomUnavail = async () => {
    if (!availRoomId || !availSessionId) {
      setError('Select Classroom and Academic Session.');
      return;
    }
    setError(null);
    try {
      await createRoomAvailability({
        classroom: Number(availRoomId),
        academic_session: Number(availSessionId),
        day_of_week: Number(availDay),
        time_slot: availSlotId ? Number(availSlotId) : null,
        is_available: false,
        reason: availReason || 'Unavailable',
      });
      setAvailReason('');
      await loadAvailabilities();
    } catch (err) {
      setError(extractApiError(err).message);
    }
  };

  const filteredCombCandidates = combCandidates.filter((c) => {
    if (!combSearch.trim()) return true;
    const q = combSearch.toLowerCase();
    return (
      c.subject_code.toLowerCase().includes(q) ||
      c.subject_name.toLowerCase().includes(q) ||
      c.faculty_name.toLowerCase().includes(q) ||
      c.programme_name.toLowerCase().includes(q) ||
      c.branches.some((b) => b.toLowerCase().includes(q)) ||
      c.semester.toLowerCase().includes(q)
    );
  });

  const handleToggleCandidateMapping = (candidateKey: string, mappingId: number) => {
    setCombSelections((prev) => {
      const current = prev[candidateKey] || [];
      const next = current.includes(mappingId)
        ? current.filter((x) => x !== mappingId)
        : [...current, mappingId];
      return { ...prev, [candidateKey]: next };
    });
  };

  const handleCombineCandidate = async (candidate: CombinedClassCandidate) => {
    const selectedIds = combSelections[candidate.key] || [];
    if (selectedIds.length < 2) {
      setError('Select at least 2 classes/sections to combine at the same time.');
      return;
    }
    setError(null);
    setMessage(null);
    try {
      await createCombinedClass({
        academic_session: candidate.academic_session,
        programme: candidate.programme,
        semester: candidate.semester,
        subject: candidate.subject,
        faculty: candidate.faculty,
        mapping_ids: selectedIds,
      });
      setCombSelections((prev) => {
        const next = { ...prev };
        delete next[candidate.key];
        return next;
      });
      setMessage(
        `Combined ${selectedIds.length} classes for ${candidate.subject_code} (${candidate.faculty_name}).`,
      );
      await loadCombinedData();
    } catch (err) {
      setError(extractApiError(err).message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Time Slots & Scheduling Rules</h2>
          <p className="text-sm text-slate-500">
            Interconnected with Timetable Configuration, Faculty/Room Availability, and Subject Requirements.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/configuration"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Edit Configurations
          </Link>
          <Link
            to="/generate"
            className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700"
          >
            Go to Generator →
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-lg border border-slate-200 bg-white p-1">
          {(
            [
              ['slots', 'Time Slots Grid'],
              ['requirements', 'Subject Requirements'],
              ['section-rooms', 'Section Rooms'],
              ['combined', 'Combined Classes'],
              ['availability', 'Faculty & Room Availability'],
            ] as [SubTab, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSubTab(key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium ${subTab === key ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
            >
              {label}
            </button>
          ))}
        </div>

        <select
          value={configId}
          onChange={(e) => {
            setConfigId(e.target.value);
            setSearchParams(e.target.value ? { configuration: e.target.value } : {});
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">Select Configuration...</option>
          {configs.map((c) => (
            <option key={c.id} value={c.id}>
              {c.school_short_form || c.school_name
                ? `[${c.school_short_form || c.school_name}] `
                : ''}
              {c.name} ({c.period_duration_minutes}m | Lunch {c.lunch_start_time}–{c.lunch_end_time})
            </option>
          ))}
        </select>
      </div>

      {error && <ErrorBanner message={error} />}
      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {message}
        </div>
      )}

      {subTab === 'slots' && (
        <div className="space-y-4">
          {activeConfig && (
            <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div>
                <label className="block text-xs font-medium text-slate-600">Day Start</label>
                <input
                  type="time"
                  value={dayStart}
                  onChange={(e) => setDayStart(e.target.value)}
                  className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Day End</label>
                <input
                  type="time"
                  value={dayEnd}
                  onChange={(e) => setDayEnd(e.target.value)}
                  className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 pb-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={overwrite}
                  onChange={(e) => setOverwrite(e.target.checked)}
                />
                Overwrite existing slots
              </label>
              <button
                type="button"
                disabled={generating}
                onClick={() => void handleGenerateSlots()}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <Play className="h-4 w-4" />
                {generating ? 'Generating...' : 'Generate Slots'}
              </button>
            </div>
          )}

          {loading ? (
            <LoadingState />
          ) : slots.length === 0 ? (
            <EmptyState
              title="No time slots generated for this configuration"
              description="Use the Generate Slots button above to build periods and the lunch break."
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Day</th>
                    <th className="px-4 py-3">Slot #</th>
                    <th className="px-4 py-3">Time Window</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {slots.map((s) => (
                    <tr key={s.id} className={s.is_lunch_break ? 'bg-amber-50/50' : ''}>
                      <td className="px-4 py-2.5 font-medium text-slate-900">{s.day_name}</td>
                      <td className="px-4 py-2.5">P{s.slot_number}</td>
                      <td className="px-4 py-2.5 font-mono text-xs">
                        <Clock className="mr-1.5 inline h-3.5 w-3.5 text-slate-400" />
                        {s.start_time} – {s.end_time}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge status={s.is_lunch_break ? 'partial' : 'resolved'} />
                        <span className="ml-2 text-xs text-slate-600">
                          {s.is_lunch_break ? 'Lunch Break' : 'Teaching'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => void handleToggleSlot(s)}
                          className={`rounded-md px-2 py-0.5 text-xs font-medium ${s.is_active
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-500'
                            }`}
                        >
                          {s.is_active ? 'Active' : 'Disabled'}
                        </button>
                      </td>
                      <td className="px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => void handleDeleteSlot(s)}
                          className="text-red-600 hover:text-red-800"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {subTab === 'requirements' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <select
              value={reqSchoolId}
              onChange={(e) => {
                setReqSchoolId(e.target.value);
                setReqProgrammeId('');
                setReqBranchId('');
                setReqSessionId('');
                setReqSemester('');
              }}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Select School...</option>
              {filterOpts.schools.map((sc) => (
                <option key={sc.id} value={sc.id}>
                  {sc.name}
                </option>
              ))}
            </select>
            <select
              value={reqProgrammeId}
              onChange={(e) => {
                setReqProgrammeId(e.target.value);
                setReqBranchId('');
                setReqSessionId('');
                setReqSemester('');
              }}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Select Programme...</option>
              {filterOpts.programmes.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <select
              value={reqBranchId}
              onChange={(e) => {
                setReqBranchId(e.target.value);
                setReqSessionId('');
                setReqSemester('');
              }}
              disabled={!reqProgrammeId}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-50"
            >
              <option value="">All Branches...</option>
              {(filterOpts.branches || []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <select
              value={reqSessionId}
              onChange={(e) => {
                setReqSessionId(e.target.value);
                setReqSemester('');
              }}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Select Session...</option>
              {(filterOpts.sessions ?? sessions).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              value={reqSemester}
              onChange={(e) => setReqSemester(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Select Semester...</option>
              {filterOpts.semesters.map((sem) => (
                <option key={sem} value={sem}>
                  {sem}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void handleInitializeRequirements()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              Initialize from Mappings
            </button>
            <button
              type="button"
              disabled={dirtyReqIds.size === 0 || savingReqs}
              onClick={() => void handleSaveRequirements()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {savingReqs
                ? 'Saving...'
                : dirtyReqIds.size > 0
                  ? `Save Changes (${dirtyReqIds.size})`
                  : 'Save Changes'}
            </button>
            <button
              type="button"
              onClick={() => void handleResetRequirements()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-4 w-4" />
              Reset to API
            </button>
          </div>

          {requirements.length === 0 ? (
            <EmptyState
              title="No subject requirements for this filter"
              description="Select Session, Programme, and Semester, then click Initialize from Mappings."
            />
          ) : (
            (() => {
              const totalTheory = requirements.reduce(
                (sum, r) => sum + r.theory_periods_per_week + r.tutorial_periods_per_week,
                0,
              );
              const totalPracPeriods = requirements.reduce(
                (sum, r) =>
                  sum + r.practical_sessions_per_week * (r.practical_consecutive_periods || 2),
                0,
              );
              const totalWeeklyPeriods = totalTheory + totalPracPeriods;
              const overLimit = totalWeeklyPeriods > 30;
              return (
                <div className="space-y-3">
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium ${overLimit
                      ? 'border-red-200 bg-red-50 text-red-800'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      }`}
                  >
                    <span>
                      Weekly Workload (filtered view): <strong>{totalWeeklyPeriods} periods/wk</strong>{' '}
                      ({totalTheory} theory + {totalPracPeriods} practical periods)
                    </span>
                    <span>
                      {overLimit
                        ? `Exceeds 30 periods/wk by ${totalWeeklyPeriods - 30} — reduce Theory/Practical below`
                        : 'Within 30 periods/wk target'}
                    </span>
                  </div>
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                    <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                      <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Subject</th>
                          <th className="px-4 py-3">Type</th>
                          <th className="px-4 py-3">Theory / wk</th>
                          <th className="px-4 py-3">Practical / wk</th>
                          <th className="px-4 py-3">Total Periods / wk</th>
                          <th className="px-4 py-3">Requires Lab</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {requirements.map((r) => {
                          const rowTotal =
                            r.theory_periods_per_week +
                            r.tutorial_periods_per_week +
                            r.practical_sessions_per_week * (r.practical_consecutive_periods || 2);
                          return (
                            <tr key={r.id}>
                              <td className="px-4 py-2.5 font-medium text-slate-900">
                                {r.subject_code} — {r.subject_name}
                              </td>
                              <td className="px-4 py-2.5 text-xs">{r.subject_type}</td>
                              <td className="px-4 py-2.5">
                                <input
                                  type="number"
                                  min={0}
                                  value={r.theory_periods_per_week}
                                  onChange={(e) =>
                                    void handleReqFieldChange(
                                      r,
                                      'theory_periods_per_week',
                                      Number(e.target.value),
                                    )
                                  }
                                  className="w-16 rounded border border-slate-300 px-2 py-1 text-xs"
                                />
                              </td>
                              <td className="px-4 py-2.5">
                                <input
                                  type="number"
                                  min={0}
                                  value={r.practical_sessions_per_week}
                                  onChange={(e) =>
                                    void handleReqFieldChange(
                                      r,
                                      'practical_sessions_per_week',
                                      Number(e.target.value),
                                    )
                                  }
                                  className="w-16 rounded border border-slate-300 px-2 py-1 text-xs"
                                />
                              </td>
                              <td className="px-4 py-2.5 text-xs font-semibold text-slate-700">
                                {rowTotal}
                              </td>
                              <td className="px-4 py-2.5">
                                <input
                                  type="checkbox"
                                  checked={r.requires_lab}
                                  onChange={(e) =>
                                    void handleReqFieldChange(r, 'requires_lab', e.target.checked)
                                  }
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()
          )}
        </div>
      )}

      {subTab === 'combined' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Available Multi-Class Assignments (Same Teacher + Same Subject)
              </h3>
              <p className="text-xs text-slate-500">
                Automatically detected from Faculty Mappings. Check 2 or more classes in any row and click Combine & Save to schedule them together.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <select
                value={combSchoolId}
                onChange={(e) => {
                  setCombSchoolId(e.target.value);
                  setCombProgrammeId('');
                  setCombBranchId('');
                  setCombSessionId('');
                  setCombSemester('');
                }}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">All Schools</option>
                {combFilterOpts.schools.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    {sc.name}
                  </option>
                ))}
              </select>
              <select
                value={combProgrammeId}
                onChange={(e) => {
                  setCombProgrammeId(e.target.value);
                  setCombBranchId('');
                  setCombSessionId('');
                  setCombSemester('');
                }}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">All Programmes</option>
                {combFilterOpts.programmes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <select
                value={combBranchId}
                onChange={(e) => {
                  setCombBranchId(e.target.value);
                  setCombSessionId('');
                  setCombSemester('');
                }}
                disabled={!combProgrammeId}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-50"
              >
                <option value="">All Branches</option>
                {(combFilterOpts.branches || []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <select
                value={combSessionId}
                onChange={(e) => {
                  setCombSessionId(e.target.value);
                  setCombSemester('');
                }}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">All Sessions</option>
                {(combFilterOpts.sessions ?? sessions).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                value={combSemester}
                onChange={(e) => setCombSemester(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">All Semesters</option>
                {combFilterOpts.semesters.map((sem) => (
                  <option key={sem} value={sem}>
                    {sem}
                  </option>
                ))}
              </select>
              <input
                type="search"
                value={combSearch}
                onChange={(e) => setCombSearch(e.target.value)}
                placeholder="Search teacher, subject, branch..."
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            {filteredCombCandidates.length === 0 ? (
              <EmptyState
                title="No multi-class teacher assignments found"
                description="No teacher is currently mapped to 2 or more sections for the same subject in this filter."
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5">Session / Sem</th>
                      <th className="px-3 py-2.5">Programme & Branch</th>
                      <th className="px-3 py-2.5">Subject</th>
                      <th className="px-3 py-2.5">Teacher</th>
                      <th className="px-3 py-2.5">Select Classes to Combine</th>
                      <th className="px-3 py-2.5">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {filteredCombCandidates.map((cand) => {
                      const selected = combSelections[cand.key] || [];
                      return (
                        <tr key={cand.key} className="hover:bg-slate-50/70">
                          <td className="px-3 py-2.5 align-top">
                            <div className="font-medium text-slate-900">{cand.session_name}</div>
                            <div className="text-slate-500">{cand.semester}</div>
                          </td>
                          <td className="px-3 py-2.5 align-top">
                            <div className="font-medium text-slate-900">{cand.programme_name}</div>
                            <div className="text-slate-500">
                              {cand.branches.length > 0 ? cand.branches.join(', ') : '—'}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 align-top">
                            <div className="font-semibold text-slate-900">{cand.subject_code}</div>
                            <div className="text-slate-600">{cand.subject_name}</div>
                          </td>
                          <td className="px-3 py-2.5 align-top font-medium text-slate-800">
                            {cand.faculty_name}
                          </td>
                          <td className="px-3 py-2.5 align-top">
                            <div className="flex flex-wrap gap-1.5">
                              {cand.mappings.map((m) => (
                                <label
                                  key={m.id}
                                  className={`inline-flex items-center gap-1.5 rounded border px-2 py-1 cursor-pointer ${m.already_combined
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                    : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                                    }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={selected.includes(m.id)}
                                    onChange={() => handleToggleCandidateMapping(cand.key, m.id)}
                                  />
                                  <span className="font-medium">
                                    {m.section_name}
                                    {m.sub_section_name ? ` (${m.sub_section_name})` : ''}
                                  </span>
                                  {m.branch_name && (
                                    <span className="text-[10px] text-slate-500">
                                      · {m.branch_name}
                                    </span>
                                  )}
                                </label>
                              ))}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 align-top">
                            <button
                              type="button"
                              disabled={selected.length < 2}
                              onClick={() => void handleCombineCandidate(cand)}
                              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 font-medium text-white hover:bg-indigo-700 disabled:opacity-40"
                            >
                              <Save className="h-3.5 w-3.5" />
                              Combine ({selected.length})
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">
              Active Combined Class Rules
            </h3>
            {combinedGroups.length === 0 ? (
              <p className="text-xs text-slate-400">No combined class rules configured yet.</p>
            ) : (
              <div className="space-y-2">
                {combinedGroups.map((cg) => (
                  <div
                    key={cg.id}
                    className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-slate-900">
                        {cg.subject_code} — {cg.subject_name}
                      </span>{' '}
                      <span className="text-slate-600">• {cg.faculty_name}</span>{' '}
                      <span className="text-indigo-700 font-medium">
                        • Classes: {cg.section_names.join(' + ')}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void deleteCombinedClass(cg.id).then(() => void loadCombinedData())
                      }
                      className="text-red-600 hover:text-red-800"
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'availability' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-3 lg:grid-cols-6">
            <select
              value={availSessionId}
              onChange={(e) => setAvailSessionId(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Session...</option>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              value={availDay}
              onChange={(e) => setAvailDay(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="0">Monday</option>
              <option value="1">Tuesday</option>
              <option value="2">Wednesday</option>
              <option value="3">Thursday</option>
              <option value="4">Friday</option>
              <option value="5">Saturday</option>
            </select>
            <select
              value={availSlotId}
              onChange={(e) => setAvailSlotId(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Whole Day</option>
              {slots
                .filter((s) => !s.is_lunch_break)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.day_name} P{s.slot_number} ({s.start_time})
                  </option>
                ))}
            </select>
            <input
              type="text"
              value={availReason}
              onChange={(e) => setAvailReason(e.target.value)}
              placeholder="Reason (optional)"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="flex gap-2">
              <select
                value={availFacultyId}
                onChange={(e) => setAvailFacultyId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs"
              >
                <option value="">Faculty...</option>
                {facultyList.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void handleAddFacultyUnavail()}
                className="shrink-0 rounded-lg bg-slate-800 px-2.5 py-2 text-xs font-medium text-white"
              >
                + Fac
              </button>
            </div>
            <div className="flex gap-2">
              <select
                value={availRoomId}
                onChange={(e) => setAvailRoomId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs"
              >
                <option value="">Room...</option>
                {classrooms.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void handleAddRoomUnavail()}
                className="shrink-0 rounded-lg bg-slate-800 px-2.5 py-2 text-xs font-medium text-white"
              >
                + Room
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <h3 className="text-sm font-semibold text-slate-900">Faculty Unavailability Overrides</h3>
              <ul className="mt-3 space-y-2 text-xs">
                {facAvail.length === 0 ? (
                  <li className="text-slate-500">No faculty overrides recorded.</li>
                ) : (
                  facAvail.map((a) => (
                    <li key={a.id} className="flex items-center justify-between rounded border border-slate-100 p-2">
                      <span>
                        <strong>{a.faculty_name}</strong> — {a.day_name} ({a.reason || 'Unavailable'})
                      </span>
                      <button
                        type="button"
                        onClick={() => void deleteFacultyAvailability(a.id).then(loadAvailabilities)}
                        className="text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))
                )}
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <h3 className="text-sm font-semibold text-slate-900">Room Unavailability Overrides</h3>
              <ul className="mt-3 space-y-2 text-xs">
                {roomAvail.length === 0 ? (
                  <li className="text-slate-500">No room overrides recorded.</li>
                ) : (
                  roomAvail.map((a) => (
                    <li key={a.id} className="flex items-center justify-between rounded border border-slate-100 p-2">
                      <span>
                        <strong>{a.classroom_name}</strong> — {a.day_name} ({a.reason || 'Unavailable'})
                      </span>
                      <button
                        type="button"
                        onClick={() => void deleteRoomAvailability(a.id).then(loadAvailabilities)}
                        className="text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))
                )}
              </ul>
            </div>
          </div>
        </div>
      )}

      {subTab === 'section-rooms' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <select
              value={reqSchoolId}
              onChange={(e) => {
                setReqSchoolId(e.target.value);
                setReqProgrammeId('');
                setReqBranchId('');
                setReqSessionId('');
                setReqSemester('');
              }}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Select School...</option>
              {filterOpts.schools.map((sc) => (
                <option key={sc.id} value={sc.id}>
                  {sc.name}
                </option>
              ))}
            </select>
            <select
              value={reqProgrammeId}
              onChange={(e) => {
                setReqProgrammeId(e.target.value);
                setReqBranchId('');
                setReqSessionId('');
                setReqSemester('');
              }}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Select Programme...</option>
              {filterOpts.programmes.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <select
              value={reqBranchId}
              onChange={(e) => {
                setReqBranchId(e.target.value);
                setReqSessionId('');
                setReqSemester('');
              }}
              disabled={!reqProgrammeId}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-50"
            >
              <option value="">All Branches</option>
              {(filterOpts.branches || []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <select
              value={reqSessionId}
              onChange={(e) => {
                setReqSessionId(e.target.value);
                setReqSemester('');
              }}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Select Session...</option>
              {(filterOpts.sessions ?? sessions).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              value={reqSemester}
              onChange={(e) => setReqSemester(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Select Semester...</option>
              {filterOpts.semesters.map((sem) => (
                <option key={sem} value={sem}>
                  {sem}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={async () => {
                if (dirtySectionIds.size === 0) return;
                setSavingSectionRooms(true);
                setError(null);
                setMessage(null);
                try {
                  const toSave = sectionRooms.filter((r) => dirtySectionIds.has(r.section));
                  const res = await bulkSaveSectionRooms({
                    assignments: toSave.map((r) => ({
                      academic_session: r.academic_session,
                      section: r.section,
                      preferred_classroom: r.preferred_classroom,
                      preferred_lab: r.preferred_lab,
                    })),
                  });
                  setMessage(`Saved ${res.saved} and cleared ${res.cleared} section room assignment(s).`);
                  await loadSectionRooms();
                } catch (err) {
                  setError(extractApiError(err).message);
                } finally {
                  setSavingSectionRooms(false);
                }
              }}
              disabled={dirtySectionIds.size === 0 || savingSectionRooms}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {savingSectionRooms
                ? 'Saving...'
                : dirtySectionIds.size > 0
                  ? `Save Changes (${dirtySectionIds.size})`
                  : 'Save Changes'}
            </button>
          </div>

          <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 px-4 py-2.5 text-xs text-indigo-800">
            Assign a <strong>Home Classroom (Theory)</strong> and <strong>Home Lab (Practical)</strong> per section.
            During timetable generation, the scheduler tries each section&apos;s assigned room first before falling back to other free suitable rooms.
          </div>

          {sectionRooms.length === 0 ? (
            <EmptyState
              title="No sections loaded"
              description="Select an Academic Session, Programme, and Semester above to assign Home Classrooms and Home Labs."
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Section</th>
                    <th className="px-4 py-3">Students</th>
                    <th className="px-4 py-3">Home Classroom (Theory)</th>
                    <th className="px-4 py-3">Home Lab (Practical)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sectionRooms.map((row) => {
                    const theoryRooms = classrooms.filter(
                      (c) => c.is_active && c.room_type === 'classroom',
                    );
                    const labRooms = classrooms.filter(
                      (c) => c.is_active && c.room_type === 'laboratory',
                    );
                    const selectedTheory = theoryRooms.find((c) => c.id === row.preferred_classroom);
                    const selectedLab = labRooms.find((c) => c.id === row.preferred_lab);
                    const theoryTooSmall =
                      selectedTheory && row.student_count > 0 && selectedTheory.capacity < row.student_count;
                    const labTooSmall =
                      selectedLab && row.student_count > 0 && selectedLab.capacity < row.student_count;

                    return (
                      <tr key={row.section} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{row.section_name}</div>
                          {row.branch_name && (
                            <div className="text-xs text-slate-500">{row.branch_name}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {row.student_count > 0 ? `${row.student_count} students` : '—'}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col gap-1">
                            <select
                              value={row.preferred_classroom ?? ''}
                              onChange={(e) => {
                                const val = e.target.value ? Number(e.target.value) : null;
                                setSectionRooms((prev) =>
                                  prev.map((item) =>
                                    item.section === row.section
                                      ? { ...item, preferred_classroom: val }
                                      : item,
                                  ),
                                );
                                setDirtySectionIds((prev) => new Set(prev).add(row.section));
                              }}
                              className="w-full min-w-[220px] rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                            >
                              <option value="">Auto (Any free classroom)</option>
                              {theoryRooms.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name} (Cap: {c.capacity}
                                  {c.has_ac ? ', AC' : ''})
                                </option>
                              ))}
                            </select>
                            {theoryTooSmall && (
                              <span className="text-[11px] font-medium text-amber-600">
                                Warning: Room capacity ({selectedTheory.capacity}) is below {row.student_count} students.
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col gap-1">
                            <select
                              value={row.preferred_lab ?? ''}
                              onChange={(e) => {
                                const val = e.target.value ? Number(e.target.value) : null;
                                setSectionRooms((prev) =>
                                  prev.map((item) =>
                                    item.section === row.section ? { ...item, preferred_lab: val } : item,
                                  ),
                                );
                                setDirtySectionIds((prev) => new Set(prev).add(row.section));
                              }}
                              className="w-full min-w-[220px] rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                            >
                              <option value="">Auto (Any free lab)</option>
                              {labRooms.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name} (Cap: {c.capacity}
                                  {c.computer_count ? `, ${c.computer_count} PCs` : ''})
                                </option>
                              ))}
                            </select>
                            {labTooSmall && (
                              <span className="text-[11px] font-medium text-amber-600">
                                Warning: Lab capacity ({selectedLab.capacity}) is below {row.student_count} students.
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}


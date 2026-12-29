import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Clock, Play, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { LoadingState } from '../../components/common/LoadingState';
import { StatusBadge } from '../../components/common/StatusBadge';
import { extractApiError } from '../../services/api';
import {
  applyFacultyTimeWindow,
  bulkSaveSectionRooms,
  clearFacultyAvailabilities,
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
  fetchCombinedFacultyInSession,
  fetchConfigurations,
  fetchFaculty,
  fetchFacultyAvailabilities,
  fetchFacultyMappingsForCombine,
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
  type FacultyMappingCombineItem,
  type SessionFacultyItem,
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
    batches: [],
    sessions: [],
    semesters: [],
  });
  const [reqSchoolId, setReqSchoolId] = useState('');
  const [reqSessionId, setReqSessionId] = useState('');
  const [reqProgrammeId, setReqProgrammeId] = useState('');
  const [reqBranchId, setReqBranchId] = useState('');
  const [reqBatch, setReqBatch] = useState('');
  const [reqSemester, setReqSemester] = useState('');
  const [requirements, setRequirements] = useState<SubjectRequirement[]>([]);
  const [dirtyReqIds, setDirtyReqIds] = useState<Set<number>>(new Set());
  const [savingReqs, setSavingReqs] = useState(false);

  const [sectionRooms, setSectionRooms] = useState<SectionRoomScopeItem[]>([]);
  const [sectionRoomFilter, setSectionRoomFilter] = useState('');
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

  // Quick Faculty Time Window state (Option A: generates FacultyAvailability overrides)
  const [winSchoolId, setWinSchoolId] = useState('');
  const [winSessions, setWinSessions] = useState<AcademicSession[]>([]);
  const [winSessionId, setWinSessionId] = useState('');
  const [winFacultyId, setWinFacultyId] = useState('');
  const [winDays, setWinDays] = useState<number[]>([0, 1, 2, 3, 4]);
  const [winMode, setWinMode] = useState<'only_between' | 'unavailable_between'>('only_between');
  const [winStartTime, setWinStartTime] = useState('10:30');
  const [winEndTime, setWinEndTime] = useState('12:40');
  const [winReason, setWinReason] = useState('');
  const [winApplying, setWinApplying] = useState(false);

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

  // Combine Classes Faculty Wise state
  const [combFacultyWiseOpen, setCombFacultyWiseOpen] = useState(false);
  const [fwSchoolId, setFwSchoolId] = useState('');
  const [fwSessionId, setFwSessionId] = useState('');
  const [fwFacultyList, setFwFacultyList] = useState<SessionFacultyItem[]>([]);
  const [fwFacultyId, setFwFacultyId] = useState('');
  const [fwMappings, setFwMappings] = useState<FacultyMappingCombineItem[]>([]);
  const [fwSelectedIds, setFwSelectedIds] = useState<number[]>([]);
  const [fwLoadingFaculty, setFwLoadingFaculty] = useState(false);
  const [fwLoadingCourses, setFwLoadingCourses] = useState(false);
  const [fwCombining, setFwCombining] = useState(false);

  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetchConfigurations(),
      fetchAcademicSessions(),
      fetchFaculty({ page: 1, page_size: 500 }),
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
    const activeSchoolId =
      subTab === 'requirements'
        ? reqSchoolId
        : subTab === 'combined'
          ? combSchoolId
          : subTab === 'availability'
            ? winSchoolId
            : '';
    if (!activeSchoolId) return;
    const match = configs.find((c) => String(c.school) === activeSchoolId);
    if (match && String(match.id) !== configId) {
      setConfigId(String(match.id));
      setSearchParams({ configuration: String(match.id) });
    }
  }, [subTab, reqSchoolId, combSchoolId, winSchoolId, configs, configId, setSearchParams]);

  useEffect(() => {
    fetchFilterOptions({
      school: winSchoolId || undefined,
    })
      .then((res) => setWinSessions(res.sessions ?? []))
      .catch(() => {});
  }, [winSchoolId]);

  useEffect(() => {
    void loadSlots();
  }, [loadSlots]);

  useEffect(() => {
    fetchFilterOptions({
      school: reqSchoolId || undefined,
      programme: reqProgrammeId || undefined,
      branch: reqBranchId || undefined,
      batch: reqBatch || undefined,
      semester: reqSemester || undefined,
    })
      .then((res) => {
        setFilterOpts(res);
        // Auto-select the mapped session when a Semester uniquely maps to 1 session
        if (reqSemester && res.sessions && res.sessions.length === 1) {
          const onlySessionId = String(res.sessions[0].id);
          setReqSessionId((prev) => (prev === onlySessionId ? prev : onlySessionId));
        }
      })
      .catch(() => { });
  }, [reqSchoolId, reqProgrammeId, reqBranchId, reqBatch, reqSemester]);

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

  const openFacultyWiseCombine = () => {
    const nextOpen = !combFacultyWiseOpen;
    setCombFacultyWiseOpen(nextOpen);
    if (nextOpen && !fwSessionId && sessions.length > 0) {
      const now = new Date();
      const year = now.getFullYear();
      const month = now.getMonth() + 1;
      const expectedHalf = month >= 7 ? `july-december-${year}` : `january-june-${year}`;
      const def =
        sessions.find((s) => s.name.trim().toLowerCase() === expectedHalf) ||
        sessions.find((s) => s.is_active) ||
        sessions[0];
      if (def) setFwSessionId(String(def.id));
    }
  };

  useEffect(() => {
    if (!combFacultyWiseOpen || !fwSessionId) {
      setFwFacultyList([]);
      return;
    }
    setFwLoadingFaculty(true);
    fetchCombinedFacultyInSession(fwSessionId, fwSchoolId || undefined)
      .then((res) => setFwFacultyList(res.results))
      .catch((err) => setError(extractApiError(err).message))
      .finally(() => setFwLoadingFaculty(false));
  }, [combFacultyWiseOpen, fwSessionId, fwSchoolId]);

  const loadFwMappings = useCallback(async () => {
    if (!combFacultyWiseOpen || !fwSessionId || !fwFacultyId) {
      setFwMappings([]);
      setFwSelectedIds([]);
      return;
    }
    setFwLoadingCourses(true);
    try {
      const res = await fetchFacultyMappingsForCombine({
        academic_session: fwSessionId,
        faculty: fwFacultyId,
        school: fwSchoolId || undefined,
      });
      setFwMappings(res.results);
      setFwSelectedIds([]);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setFwLoadingCourses(false);
    }
  }, [combFacultyWiseOpen, fwSessionId, fwFacultyId, fwSchoolId]);

  useEffect(() => {
    void loadFwMappings();
  }, [loadFwMappings]);

  const handleToggleFwMapping = (mappingId: number) => {
    const target = fwMappings.find((m) => m.id === mappingId);
    if (!target) return;
    setFwSelectedIds((prev) => {
      if (prev.includes(mappingId)) {
        return prev.filter((id) => id !== mappingId);
      }
      if (prev.length > 0) {
        const lockedItem = fwMappings.find((m) => m.id === prev[0]);
        if (
          lockedItem &&
          lockedItem.semester.trim().toLowerCase() !== target.semester.trim().toLowerCase()
        ) {
          setError(
            `Only same-semester classes can be combined. Uncheck ${lockedItem.semester} classes first to select ${target.semester}.`,
          );
          return prev;
        }
      }
      setError(null);
      return [...prev, mappingId];
    });
  };

  const handleCombineFwSelected = async () => {
    if (fwSelectedIds.length < 2) {
      setError('Select at least 2 classes to combine.');
      return;
    }
    const chosen = fwMappings.filter((m) => fwSelectedIds.includes(m.id));
    if (chosen.length < 2) return;
    const distinctSems = new Set(chosen.map((c) => c.semester.trim().toLowerCase()));
    if (distinctSems.size > 1) {
      setError(
        'Only same-semester classes can be combined. Different programmes are allowed, but different semesters cannot be combined.',
      );
      return;
    }
    const primary = chosen[0];
    setFwCombining(true);
    setError(null);
    setMessage(null);
    try {
      await createCombinedClass({
        academic_session: primary.academic_session,
        programme: primary.programme,
        semester: primary.semester,
        faculty: primary.faculty,
        subject: primary.subject,
        mapping_ids: fwSelectedIds,
      });
      setMessage(
        `Combined ${fwSelectedIds.length} classes for ${primary.faculty_name} (${chosen
          .map((c) => `${c.section_name} ${c.subject_code}`)
          .join(' + ')}).`,
      );
      await loadFwMappings();
      await loadCombinedData();
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setFwCombining(false);
    }
  };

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
      setSectionRoomFilter('');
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

  const handleToggleWinDay = (dayVal: number) => {
    setWinDays((prev) =>
      prev.includes(dayVal) ? prev.filter((d) => d !== dayVal) : [...prev, dayVal].sort((a, b) => a - b),
    );
  };

  const handleApplyTimeWindow = async () => {
    if (!winSessionId || !winFacultyId || !configId) {
      setError('Select a Configuration (top right), Academic Session, and Faculty first.');
      return;
    }
    if (winDays.length === 0) {
      setError('Select at least one day.');
      return;
    }
    setWinApplying(true);
    setError(null);
    setMessage(null);
    try {
      const res = await applyFacultyTimeWindow({
        faculty: Number(winFacultyId),
        academic_session: Number(winSessionId),
        configuration: Number(configId),
        days: winDays,
        mode: winMode,
        start_time: winStartTime,
        end_time: winEndTime,
        reason: winReason.trim() || undefined,
      });
      setMessage(
        `Applied time window: blocked ${res.blocked_slots} of ${res.total_checked} slot(s) (${res.reason}).`,
      );
      setWinReason('');
      await loadAvailabilities();
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setWinApplying(false);
    }
  };

  const handleClearFacultyOverrides = async (facultyId: number, facultyName: string) => {
    if (!window.confirm(`Clear all unavailability overrides for ${facultyName}?`)) return;
    setError(null);
    setMessage(null);
    try {
      const res = await clearFacultyAvailabilities({
        faculty: facultyId,
        academic_session: availSessionId ? Number(availSessionId) : undefined,
      });
      setMessage(`Cleared ${res.deleted} override(s) for ${facultyName}.`);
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
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-5 py-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Academic Scope</h3>
                <p className="text-xs text-slate-500">
                  Choose School, Programme, Branch, Batch, and Semester to see the mapped Session. Leave Batch on &ldquo;All Batches&rdquo; to view all semesters.
                </p>
              </div>
              {reqSemester && filterOpts.sessions && filterOpts.sessions.length > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-700">
                  Mapped Session: {filterOpts.sessions.map((s) => s.name).join(', ')}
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
                    value={reqSchoolId}
                    onChange={(e) => {
                      setReqSchoolId(e.target.value);
                      setReqProgrammeId('');
                      setReqBranchId('');
                      setReqBatch('');
                      setReqSemester('');
                      setReqSessionId('');
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  >
                    <option value="">Select School...</option>
                    {filterOpts.schools.map((sc) => (
                      <option key={sc.id} value={sc.id}>
                        {sc.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    2. Programme
                  </label>
                  <select
                    value={reqProgrammeId}
                    onChange={(e) => {
                      setReqProgrammeId(e.target.value);
                      setReqBranchId('');
                      setReqBatch('');
                      setReqSemester('');
                      setReqSessionId('');
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  >
                    <option value="">Select Programme...</option>
                    {filterOpts.programmes.map((p) => (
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
                    value={reqBranchId}
                    onChange={(e) => {
                      setReqBranchId(e.target.value);
                      setReqBatch('');
                      setReqSemester('');
                      setReqSessionId('');
                    }}
                    disabled={!reqProgrammeId}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-400"
                  >
                    <option value="">All Branches</option>
                    {(filterOpts.branches || []).map((b) => (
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
                    value={reqBatch}
                    onChange={(e) => {
                      setReqBatch(e.target.value);
                      setReqSemester('');
                      setReqSessionId('');
                    }}
                    disabled={!reqProgrammeId}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-400"
                  >
                    <option value="">All Batches (Show all semesters)</option>
                    {(filterOpts.batches || []).map((batchVal) => (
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
                    value={reqSemester}
                    onChange={(e) => {
                      setReqSemester(e.target.value);
                      setReqSessionId('');
                    }}
                    disabled={!reqProgrammeId}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-400"
                  >
                    <option value="">Select Semester...</option>
                    {filterOpts.semesters.map((sem) => (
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
                    value={reqSessionId}
                    onChange={(e) => {
                      setReqSessionId(e.target.value);
                      setSectionRoomFilter('');
                    }}
                    className="w-full rounded-lg border border-indigo-200 bg-indigo-50/40 px-3 py-2 text-sm font-medium text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  >
                    <option value="">
                      {reqSemester ? 'Select Session...' : 'Pick Semester first...'}
                    </option>
                    {(filterOpts.sessions ?? sessions).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3.5">
                <div className="text-xs text-slate-500">
                  {filterOpts.semesters.length > 0 && (
                    <span>
                      {filterOpts.semesters.length}{' '}
                      {filterOpts.semesters.length === 1 ? 'semester' : 'semesters'} available
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleResetRequirements()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset to API
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleInitializeRequirements()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Initialize from Mappings
                  </button>
                  <button
                    type="button"
                    disabled={dirtyReqIds.size === 0 || savingReqs}
                    onClick={() => void handleSaveRequirements()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {savingReqs
                      ? 'Saving...'
                      : dirtyReqIds.size > 0
                        ? `Save Changes (${dirtyReqIds.size})`
                        : 'Save Changes'}
                  </button>
                </div>
              </div>
            </div>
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
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {combFacultyWiseOpen
                    ? 'Combine Classes Faculty Wise'
                    : 'Available Multi-Class Assignments (Same Teacher + Same Subject)'}
                </h3>
                <p className="text-xs text-slate-500">
                  {combFacultyWiseOpen
                    ? 'Pick a session (defaults to current session), select a faculty member, then combine their assigned courses.'
                    : 'Automatically detected from Faculty Mappings. Check 2 or more classes in any row and click Combine & Save to schedule them together.'}
                </p>
              </div>
              <button
                type="button"
                onClick={openFacultyWiseCombine}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition ${
                  combFacultyWiseOpen
                    ? 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    : 'bg-indigo-600 text-white hover:bg-indigo-700'
                }`}
              >
                {combFacultyWiseOpen ? '← Back to All Assignments' : 'Combine Classes Faculty Wise'}
              </button>
            </div>

            {combFacultyWiseOpen && (
              <div className="space-y-4 border-t border-slate-100 pt-4">
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      1. School
                    </label>
                    <select
                      value={fwSchoolId}
                      onChange={(e) => {
                        setFwSchoolId(e.target.value);
                        setFwFacultyId('');
                        setFwMappings([]);
                        setFwSelectedIds([]);
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                    >
                      <option value="">All Schools</option>
                      {combFilterOpts.schools.map((sc) => (
                        <option key={sc.id} value={sc.id}>
                          {sc.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      2. Academic Session (Master Data)
                    </label>
                    <select
                      value={fwSessionId}
                      onChange={(e) => {
                        setFwSessionId(e.target.value);
                        setFwFacultyId('');
                        setFwMappings([]);
                        setFwSelectedIds([]);
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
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
                    <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      3. Faculty Member ({fwFacultyList.length} assigned)
                    </label>
                    <select
                      value={fwFacultyId}
                      onChange={(e) => setFwFacultyId(e.target.value)}
                      disabled={!fwSessionId || fwLoadingFaculty}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-400"
                    >
                      <option value="">
                        {fwLoadingFaculty
                          ? 'Loading faculty...'
                          : !fwSessionId
                            ? 'Select Session first...'
                            : 'Select Faculty Member...'}
                      </option>
                      {fwFacultyList.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name} ({f.mapping_count} class{f.mapping_count === 1 ? '' : 'es'})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {!fwFacultyId ? (
                  <EmptyState
                    title="Select a faculty member"
                    description="Choose a school, session, and faculty member above to view all their assigned courses and combine any 2 or more classes."
                  />
                ) : fwLoadingCourses ? (
                  <LoadingState message="Loading faculty courses..." />
                ) : fwMappings.length === 0 ? (
                  <EmptyState
                    title="No assigned courses found"
                    description="This faculty member has no mapped classes in the selected school and session."
                  />
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-slate-600">
                        {fwSelectedIds.length > 0 ? (
                          (() => {
                            const lockedSem = fwMappings.find((x) => x.id === fwSelectedIds[0])?.semester;
                            return (
                              <>
                                Combining <strong className="text-indigo-700">{lockedSem}</strong>{' '}
                                classes — different programmes allowed, different semesters disabled.
                              </>
                            );
                          })()
                        ) : (
                          <>
                            Showing all <strong>{fwMappings.length}</strong> assigned course(s). Check any{' '}
                            <strong>2 or more</strong> classes from the <strong>same semester</strong> (same or different programmes).
                          </>
                        )}
                      </span>
                      <button
                        type="button"
                        disabled={fwSelectedIds.length < 2 || fwCombining}
                        onClick={() => void handleCombineFwSelected()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-40"
                      >
                        <Save className="h-3.5 w-3.5" />
                        {fwCombining
                          ? 'Combining...'
                          : `Combine Selected (${fwSelectedIds.length})`}
                      </button>
                    </div>

                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                        <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
                          <tr>
                            <th className="w-10 px-3 py-2.5 text-center">Select</th>
                            <th className="px-3 py-2.5">Course</th>
                            <th className="px-3 py-2.5">Type</th>
                            <th className="px-3 py-2.5">Programme &amp; Branch</th>
                            <th className="px-3 py-2.5">Semester</th>
                            <th className="px-3 py-2.5">Section</th>
                            <th className="px-3 py-2.5">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                          {(() => {
                            const lockedSem =
                              fwSelectedIds.length > 0
                                ? fwMappings
                                    .find((x) => x.id === fwSelectedIds[0])
                                    ?.semester.trim()
                                    .toLowerCase() || ''
                                : '';
                            return fwMappings.map((m) => {
                              const checked = fwSelectedIds.includes(m.id);
                              const wrongSemester =
                                Boolean(lockedSem) &&
                                !checked &&
                                m.semester.trim().toLowerCase() !== lockedSem;
                              return (
                                <tr
                                  key={m.id}
                                  onClick={() => {
                                    if (!wrongSemester) handleToggleFwMapping(m.id);
                                  }}
                                  title={
                                    wrongSemester
                                      ? 'Only same-semester classes can be combined (different programmes allowed).'
                                      : undefined
                                  }
                                  className={`transition ${
                                    checked
                                      ? 'cursor-pointer bg-indigo-50/60'
                                      : wrongSemester
                                        ? 'cursor-not-allowed bg-slate-50/70 opacity-45'
                                        : 'cursor-pointer hover:bg-slate-50'
                                  }`}
                                >
                                  <td className="px-3 py-2.5 text-center">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      disabled={wrongSemester}
                                      onChange={() => handleToggleFwMapping(m.id)}
                                      onClick={(e) => e.stopPropagation()}
                                    />
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <div className="font-semibold text-slate-900">{m.subject_code}</div>
                                    <div className="text-slate-600">{m.subject_name}</div>
                                  </td>
                                  <td className="px-3 py-2.5 text-slate-600">
                                    {m.subject_type || '—'}
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <div className="font-medium text-slate-900">{m.programme_name}</div>
                                    {m.branch_name && (
                                      <div className="text-slate-500">{m.branch_name}</div>
                                    )}
                                  </td>
                                  <td className="px-3 py-2.5 text-slate-700">{m.semester}</td>
                                  <td className="px-3 py-2.5">
                                    <span className="font-semibold text-slate-900">
                                      {m.section_name}
                                      {m.sub_section_name ? ` (${m.sub_section_name})` : ''}
                                    </span>
                                    {m.student_count > 0 && (
                                      <span className="ml-1 text-slate-500">
                                        ({m.student_count})
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-3 py-2.5">
                                    {m.already_combined ? (
                                      <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                                        Combined
                                      </span>
                                    ) : (
                                      <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                                        Single
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            });
                          })()}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {!combFacultyWiseOpen && (
            <>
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
            </>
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
          {/* Quick Faculty Time Window Generator (Option A) */}
          <div className="rounded-xl border border-indigo-200 bg-white p-4 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Set Faculty Time Window
                </h3>
                <p className="text-xs text-slate-500">
                  Automatically blocks all slots outside (or inside) a teacher&apos;s preferred time range for the selected days.
                </p>
              </div>
              {activeConfig && (
                <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-700">
                  Config: {activeConfig.name} · Lunch {activeConfig.lunch_start_time.slice(0, 5)}–{activeConfig.lunch_end_time.slice(0, 5)}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
              <div>
                <label className="block text-[11px] font-medium text-slate-600">School</label>
                <select
                  value={winSchoolId}
                  onChange={(e) => {
                    setWinSchoolId(e.target.value);
                    setWinSessionId('');
                    setWinFacultyId('');
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">All Schools</option>
                  {filterOpts.schools.map((sc) => (
                    <option key={sc.id} value={sc.id}>
                      {sc.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600">Session</label>
                <select
                  value={winSessionId}
                  onChange={(e) => setWinSessionId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Select Session...</option>
                  {(winSessions.length > 0 ? winSessions : sessions).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600">Faculty</label>
                <select
                  value={winFacultyId}
                  onChange={(e) => setWinFacultyId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Select Faculty...</option>
                  {facultyList
                    .filter(
                      (f) =>
                        f.kind?.toLowerCase() !== 'online' &&
                        !f.registration_no?.toUpperCase().startsWith('TEST') &&
                        (!winSchoolId || String(f.school) === winSchoolId),
                    )
                    .map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600">Rule Mode</label>
                <select
                  value={winMode}
                  onChange={(e) =>
                    setWinMode(e.target.value as 'only_between' | 'unavailable_between')
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="only_between">Only Available Between</option>
                  <option value="unavailable_between">Unavailable Between</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600">From</label>
                <input
                  type="time"
                  value={winStartTime}
                  onChange={(e) => setWinStartTime(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-medium text-slate-600">To</label>
                  {activeConfig && (
                    <button
                      type="button"
                      onClick={() => setWinEndTime(activeConfig.lunch_start_time.slice(0, 5))}
                      className="text-[11px] font-medium text-indigo-600 hover:underline"
                    >
                      Set to Lunch ({activeConfig.lunch_start_time.slice(0, 5)})
                    </button>
                  )}
                </div>
                <input
                  type="time"
                  value={winEndTime}
                  onChange={(e) => setWinEndTime(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] font-medium text-slate-600">Days:</span>
                {(
                  [
                    [0, 'Mon'],
                    [1, 'Tue'],
                    [2, 'Wed'],
                    [3, 'Thu'],
                    [4, 'Fri'],
                    [5, 'Sat'],
                  ] as [number, string][]
                ).map(([dayVal, label]) => {
                  const active = winDays.includes(dayVal);
                  return (
                    <button
                      key={dayVal}
                      type="button"
                      onClick={() => handleToggleWinDay(dayVal)}
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                        active
                          ? 'border-indigo-600 bg-indigo-600 text-white'
                          : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-1 flex-wrap items-center justify-end gap-2 min-w-[240px]">
                <input
                  type="text"
                  value={winReason}
                  onChange={(e) => setWinReason(e.target.value)}
                  placeholder="Reason (optional, e.g. Approved timing)"
                  className="w-full sm:w-60 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  disabled={winApplying || !winSessionId || !winFacultyId || !configId}
                  onClick={() => void handleApplyTimeWindow()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Clock className="h-3.5 w-3.5" />
                  {winApplying ? 'Applying...' : 'Apply Window'}
                </button>
              </div>
            </div>
          </div>

          {/* Single-Slot Manual Override */}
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
                {facultyList
                  .filter(
                    (f) =>
                      f.kind?.toLowerCase() !== 'online' &&
                      !f.registration_no?.toUpperCase().startsWith('TEST'),
                  )
                  .map((f) => (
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
              {facAvail.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">No faculty overrides recorded.</p>
              ) : (
                <div className="mt-3 space-y-3 text-xs">
                  {Array.from(
                    facAvail
                      .reduce((map, a) => {
                        const existing = map.get(a.faculty);
                        if (!existing) {
                          map.set(a.faculty, { name: a.faculty_name, items: [a] });
                        } else {
                          existing.items.push(a);
                        }
                        return map;
                      }, new Map<number, { name: string; items: FacultyAvailability[] }>())
                      .entries(),
                  ).map(([facId, group]) => (
                    <div key={facId} className="rounded-lg border border-slate-200 bg-slate-50/50 p-2.5">
                      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200">
                        <span className="font-semibold text-slate-900">
                          {group.name} ({group.items.length} blocked)
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleClearFacultyOverrides(facId, group.name)}
                          className="text-[11px] font-medium text-red-600 hover:underline"
                        >
                          Clear All
                        </button>
                      </div>
                      <ul className="mt-1.5 max-h-40 space-y-1 overflow-y-auto">
                        {group.items.map((a) => (
                          <li
                            key={a.id}
                            className="flex items-center justify-between gap-2 rounded bg-white px-2 py-1 border border-slate-100"
                          >
                            <span>
                              <strong>{a.day_name}</strong> · {a.slot_label || 'Whole Day'}{' '}
                              <span className="text-slate-500">({a.reason || 'Unavailable'})</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => void deleteFacultyAvailability(a.id).then(loadAvailabilities)}
                              className="text-red-600 hover:text-red-800"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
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
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-5 py-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Academic Scope</h3>
                <p className="text-xs text-slate-500">
                  Choose School, Programme, Branch, Batch, and Semester to see the mapped Session and assign Home Classrooms &amp; Labs.
                </p>
              </div>
              {reqSemester && filterOpts.sessions && filterOpts.sessions.length > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-700">
                  Mapped Session: {filterOpts.sessions.map((s) => s.name).join(', ')}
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
                    value={reqSchoolId}
                    onChange={(e) => {
                      setReqSchoolId(e.target.value);
                      setReqProgrammeId('');
                      setReqBranchId('');
                      setReqBatch('');
                      setReqSemester('');
                      setReqSessionId('');
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  >
                    <option value="">Select School...</option>
                    {filterOpts.schools.map((sc) => (
                      <option key={sc.id} value={sc.id}>
                        {sc.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    2. Programme
                  </label>
                  <select
                    value={reqProgrammeId}
                    onChange={(e) => {
                      setReqProgrammeId(e.target.value);
                      setReqBranchId('');
                      setReqBatch('');
                      setReqSemester('');
                      setReqSessionId('');
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  >
                    <option value="">Select Programme...</option>
                    {filterOpts.programmes.map((p) => (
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
                    value={reqBranchId}
                    onChange={(e) => {
                      setReqBranchId(e.target.value);
                      setReqBatch('');
                      setReqSemester('');
                      setReqSessionId('');
                    }}
                    disabled={!reqProgrammeId}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-400"
                  >
                    <option value="">All Branches</option>
                    {(filterOpts.branches || []).map((b) => (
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
                    value={reqBatch}
                    onChange={(e) => {
                      setReqBatch(e.target.value);
                      setReqSemester('');
                      setReqSessionId('');
                    }}
                    disabled={!reqProgrammeId}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-400"
                  >
                    <option value="">All Batches (Show all semesters)</option>
                    {(filterOpts.batches || []).map((batchVal) => (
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
                    value={reqSemester}
                    onChange={(e) => {
                      setReqSemester(e.target.value);
                      setReqSessionId('');
                    }}
                    disabled={!reqProgrammeId}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-400"
                  >
                    <option value="">Select Semester...</option>
                    {filterOpts.semesters.map((sem) => (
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
                    value={reqSessionId}
                    onChange={(e) => {
                      setReqSessionId(e.target.value);
                      setSectionRoomFilter('');
                    }}
                    className="w-full rounded-lg border border-indigo-200 bg-indigo-50/40 px-3 py-2 text-sm font-medium text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  >
                    <option value="">
                      {reqSemester ? 'Select Session...' : 'Pick Semester first...'}
                    </option>
                    {(filterOpts.sessions ?? sessions).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    7. Section
                  </label>
                  <select
                    value={sectionRoomFilter}
                    onChange={(e) => setSectionRoomFilter(e.target.value)}
                    disabled={sectionRooms.length === 0}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-400"
                  >
                    <option value="">
                      {sectionRooms.length > 0
                        ? `All Sections (${sectionRooms.length})`
                        : 'Select scope above to load sections...'}
                    </option>
                    {sectionRooms.map((sec) => (
                      <option key={sec.section} value={String(sec.section)}>
                        Section {sec.section_name}
                        {sec.branch_name ? ` — ${sec.branch_name}` : ''}
                        {sec.student_count > 0 ? ` (${sec.student_count} students)` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3.5">
                <div className="text-xs text-slate-500">
                  {filterOpts.semesters.length > 0 && (
                    <span>
                      {filterOpts.semesters.length}{' '}
                      {filterOpts.semesters.length === 1 ? 'semester' : 'semesters'} available
                    </span>
                  )}
                </div>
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
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingSectionRooms
                    ? 'Saving...'
                    : dirtySectionIds.size > 0
                      ? `Save Changes (${dirtySectionIds.size})`
                      : 'Save Changes'}
                </button>
              </div>
            </div>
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
                  {sectionRooms
                    .filter((row) => !sectionRoomFilter || String(row.section) === sectionRoomFilter)
                    .map((row) => {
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


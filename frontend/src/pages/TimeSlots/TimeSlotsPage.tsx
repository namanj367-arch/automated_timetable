import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Clock, Play, Plus, Trash2 } from 'lucide-react';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { LoadingState } from '../../components/common/LoadingState';
import { StatusBadge } from '../../components/common/StatusBadge';
import { extractApiError } from '../../services/api';
import {
  createFacultyAvailability,
  createRoomAvailability,
  deleteFacultyAvailability,
  deleteRoomAvailability,
  deleteTimeSlot,
  fetchAcademicSessions,
  fetchClassrooms,
  fetchConfigurations,
  fetchFaculty,
  fetchFacultyAvailabilities,
  fetchFilterOptions,
  fetchRoomAvailabilities,
  fetchSubjectRequirements,
  fetchTimeSlots,
  generateTimeSlots,
  initializeSubjectRequirements,
  updateSubjectRequirement,
  updateTimeSlot,
} from '../../services/masterService';
import type {
  AcademicSession,
  Classroom,
  DynamicFilterOptions,
  Faculty,
  FacultyAvailability,
  RoomAvailability,
  SubjectRequirement,
  TimeSlot,
  TimetableConfiguration,
} from '../../types/api';

type SubTab = 'slots' | 'requirements' | 'availability';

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
    semesters: [],
  });
  const [reqSessionId, setReqSessionId] = useState('');
  const [reqProgrammeId, setReqProgrammeId] = useState('');
  const [reqBranchId, setReqBranchId] = useState('');
  const [reqSemester, setReqSemester] = useState('');
  const [requirements, setRequirements] = useState<SubjectRequirement[]>([]);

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

  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetchConfigurations(),
      fetchAcademicSessions(),
      fetchFaculty({ page: 1 }),
      fetchClassrooms({ page: 1 }),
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
    void loadSlots();
  }, [loadSlots]);

  useEffect(() => {
    fetchFilterOptions({
      academic_session: reqSessionId || undefined,
      programme: reqProgrammeId || undefined,
      branch: reqBranchId || undefined,
    })
      .then(setFilterOpts)
      .catch(() => {});
  }, [reqSessionId, reqProgrammeId, reqBranchId]);

  const loadRequirements = useCallback(async () => {
    try {
      const res = await fetchSubjectRequirements({
        academic_session: reqSessionId || undefined,
        programme: reqProgrammeId || undefined,
        branch: reqBranchId || undefined,
        semester: reqSemester || undefined,
      });
      setRequirements(res.results);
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
    if (subTab === 'requirements') void loadRequirements();
    if (subTab === 'availability') void loadAvailabilities();
  }, [subTab, loadRequirements, loadAvailabilities]);

  const activeConfig = configs.find((c) => String(c.id) === configId) || null;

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

  const handleReqFieldChange = async (
    req: SubjectRequirement,
    field: 'theory_periods_per_week' | 'practical_sessions_per_week' | 'requires_lab',
    value: number | boolean,
  ) => {
    try {
      await updateSubjectRequirement(req.id, { [field]: value, is_admin_override: true });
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
              ['availability', 'Faculty & Room Availability'],
            ] as [SubTab, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSubTab(key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                subTab === key ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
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
                          className={`rounded-md px-2 py-0.5 text-xs font-medium ${
                            s.is_active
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
              value={reqSessionId}
              onChange={(e) => {
                setReqSessionId(e.target.value);
                setReqProgrammeId('');
                setReqBranchId('');
                setReqSemester('');
              }}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Select Session...</option>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              value={reqProgrammeId}
              onChange={(e) => {
                setReqProgrammeId(e.target.value);
                setReqBranchId('');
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
                setReqSemester('');
              }}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">All Branches...</option>
              {(filterOpts.branches || []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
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
          </div>

          {requirements.length === 0 ? (
            <EmptyState
              title="No subject requirements for this filter"
              description="Select Session, Programme, and Semester, then click Initialize from Mappings."
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Subject</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Theory / wk</th>
                    <th className="px-4 py-3">Practical / wk</th>
                    <th className="px-4 py-3">Requires Lab</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {requirements.map((r) => (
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
                  ))}
                </tbody>
              </table>
            </div>
          )}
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
    </div>
  );
}


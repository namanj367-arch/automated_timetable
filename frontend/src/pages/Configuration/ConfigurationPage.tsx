import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { LoadingState } from '../../components/common/LoadingState';
import { Modal } from '../../components/common/Modal';
import { extractApiError } from '../../services/api';
import {
  createConfiguration,
  deleteConfiguration,
  fetchConfigurations,
  generateTimeSlots,
  updateConfiguration,
} from '../../services/masterService';
import type { TimetableConfiguration } from '../../types/api';

const WEEKDAYS = [
  { value: 0, label: 'Mon' },
  { value: 1, label: 'Tue' },
  { value: 2, label: 'Wed' },
  { value: 3, label: 'Thu' },
  { value: 4, label: 'Fri' },
  { value: 5, label: 'Sat' },
  { value: 6, label: 'Sun' },
];

interface ConfigFormValues {
  name: string;
  period_duration_minutes: number;
  lunch_start_time: string;
  lunch_end_time: string;
  practical_consecutive_periods: number;
  max_daily_periods_per_section: number;
  is_default: boolean;
}

const DEFAULT_FORM: ConfigFormValues = {
  name: '',
  period_duration_minutes: 50,
  lunch_start_time: '12:40',
  lunch_end_time: '13:40',
  practical_consecutive_periods: 2,
  max_daily_periods_per_section: 7,
  is_default: true,
};

export function ConfigurationPage() {
  const [configs, setConfigs] = useState<TimetableConfiguration[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TimetableConfiguration | null>(null);
  const [workingDays, setWorkingDays] = useState<number[]>([0, 1, 2, 3, 4]);

  const { register, handleSubmit, reset } = useForm<ConfigFormValues>({
    defaultValues: DEFAULT_FORM,
  });

  const loadConfigs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchConfigurations();
      setConfigs(res.results);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadConfigs();
  }, [loadConfigs]);

  const openCreate = () => {
    setEditing(null);
    setWorkingDays([0, 1, 2, 3, 4]);
    reset(DEFAULT_FORM);
    setModalOpen(true);
  };

  const openEdit = (cfg: TimetableConfiguration) => {
    setEditing(cfg);
    setWorkingDays(cfg.working_days.length > 0 ? cfg.working_days : [0, 1, 2, 3, 4]);
    reset({
      name: cfg.name,
      period_duration_minutes: cfg.period_duration_minutes,
      lunch_start_time: cfg.lunch_start_time.slice(0, 5),
      lunch_end_time: cfg.lunch_end_time.slice(0, 5),
      practical_consecutive_periods: cfg.practical_consecutive_periods,
      max_daily_periods_per_section: cfg.max_daily_periods_per_section,
      is_default: cfg.is_default,
    });
    setModalOpen(true);
  };

  const toggleDay = (day: number) => {
    setWorkingDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b),
    );
  };

  const onSubmit = async (values: ConfigFormValues) => {
    if (workingDays.length === 0) {
      setError('Select at least one working day.');
      return;
    }
    setError(null);
    try {
      const periodsPerDay = Number(values.max_daily_periods_per_section);
      const payload = {
        ...values,
        working_days: workingDays,
        period_duration_minutes: Number(values.period_duration_minutes),
        practical_consecutive_periods: Number(values.practical_consecutive_periods),
        max_daily_periods_per_section: periodsPerDay,
        max_daily_periods_per_faculty: periodsPerDay,
      };
      const saved = editing
        ? await updateConfiguration(editing.id, payload)
        : await createConfiguration(payload);
      try {
        await generateTimeSlots(saved.id, {
          day_start: '09:20',
          day_end: '17:00',
          overwrite: true,
        });
      } catch {
        // Ignore if existing slots are already referenced by generated timetables
      }
      setModalOpen(false);
      reset(DEFAULT_FORM);
      await loadConfigs();
    } catch (err) {
      setError(extractApiError(err).message);
    }
  };

  const handleDelete = async (cfg: TimetableConfiguration) => {
    if (!window.confirm(`Delete configuration "${cfg.name}"?`)) return;
    setError(null);
    try {
      await deleteConfiguration(cfg.id);
      await loadConfigs();
    } catch (err) {
      setError(extractApiError(err).message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Timetable Configuration</h2>
          <p className="text-sm text-slate-500">
            Database-backed scheduling rules (working days, period duration, lunch break, practical blocks, and daily limits).
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          New Configuration
        </button>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadConfigs} />}

      {loading ? (
        <LoadingState />
      ) : configs.length === 0 ? (
        <EmptyState
          title="No timetable configurations found"
          description="Create a configuration profile defining working days, period length, and lunch break rules."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {configs.map((cfg) => (
            <div key={cfg.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900">{cfg.name}</h3>
                <div className="flex items-center gap-2">
                  {cfg.is_default && (
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                      Default
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => openEdit(cfg)}
                    className="text-xs font-medium text-slate-600 hover:text-indigo-600"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(cfg)}
                    title="Delete configuration"
                    className="text-red-600 hover:text-red-800"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-y-2 text-xs">
                <dt className="text-slate-500">Working Days</dt>
                <dd className="font-medium text-slate-900">
                  {cfg.working_days
                    .map((d) => WEEKDAYS.find((w) => w.value === d)?.label ?? String(d))
                    .join(', ')}
                </dd>
                <dt className="text-slate-500">Period Duration</dt>
                <dd className="font-medium text-slate-900">{cfg.period_duration_minutes} mins</dd>
                <dt className="text-slate-500">Lunch Break</dt>
                <dd className="font-medium text-slate-900">
                  {cfg.lunch_start_time} – {cfg.lunch_end_time}
                </dd>
                <dt className="text-slate-500">Practical Block</dt>
                <dd className="font-medium text-slate-900">
                  {cfg.practical_consecutive_periods} consecutive periods
                </dd>
                <dt className="text-slate-500">No. of Periods / Day</dt>
                <dd className="font-medium text-slate-900">
                  {cfg.max_daily_periods_per_section} periods
                </dd>
              </dl>
              <div className="mt-4 border-t border-slate-100 pt-3">
                <Link
                  to={`/time-slots?configuration=${cfg.id}`}
                  className="text-xs font-medium text-indigo-600 hover:underline"
                >
                  Manage Time Slots for this Configuration →
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? `Edit ${editing.name}` : 'Create Timetable Configuration'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700">Configuration Name</label>
            <input {...register('name', { required: true })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Working Days</label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {WEEKDAYS.map((day) => {
                const active = workingDays.includes(day.value);
                return (
                  <button
                    key={day.value}
                    type="button"
                    onClick={() => toggleDay(day.value)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${active
                        ? 'border-indigo-600 bg-indigo-600 text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                  >
                    {day.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700">Period Duration (min)</label>
              <input type="number" {...register('period_duration_minutes', { required: true })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Practical Consecutive Periods</label>
              <input type="number" {...register('practical_consecutive_periods', { required: true })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Lunch Start</label>
              <input type="time" {...register('lunch_start_time', { required: true })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Lunch End</label>
              <input type="time" {...register('lunch_end_time', { required: true })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-medium text-slate-700">No. of Periods per Day</label>
              <input
                type="number"
                min={1}
                {...register('max_daily_periods_per_section', { required: true, min: 1 })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" {...register('is_default')} />
            Set as default configuration
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">
              Cancel
            </button>
            <button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
              {editing ? 'Save Changes' : 'Create'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

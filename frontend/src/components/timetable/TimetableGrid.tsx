import { EmptyState } from '../common/EmptyState';
import type { TimeSlot, TimetableEntry } from '../../types/api';

interface TimetableGridProps {
  slots: TimeSlot[];
  entries: TimetableEntry[];
  dayFilter?: number | null;
}

const DAY_NAMES: Record<number, string> = {
  0: 'Monday',
  1: 'Tuesday',
  2: 'Wednesday',
  3: 'Thursday',
  4: 'Friday',
  5: 'Saturday',
  6: 'Sunday',
};

export function TimetableGrid({ slots, entries, dayFilter = null }: TimetableGridProps) {
  if (entries.length === 0 && slots.length === 0) {
    return (
      <EmptyState
        title="No timetable entries to display"
        description="Select a generated timetable or adjust your active filters."
      />
    );
  }

  // Derive unique slot columns sorted by slot_number
  const slotMap = new Map<number, { slot_number: number; start_time: string; end_time: string; is_lunch_break: boolean }>();
  for (const s of slots) {
    if (!slotMap.has(s.slot_number)) {
      slotMap.set(s.slot_number, {
        slot_number: s.slot_number,
        start_time: s.start_time.slice(0, 5),
        end_time: s.end_time.slice(0, 5),
        is_lunch_break: s.is_lunch_break,
      });
    }
  }
  for (const e of entries) {
    if (!slotMap.has(e.slot_number)) {
      slotMap.set(e.slot_number, {
        slot_number: e.slot_number,
        start_time: e.start_time.slice(0, 5),
        end_time: e.end_time.slice(0, 5),
        is_lunch_break: false,
      });
    }
  }

  const columns = Array.from(slotMap.values()).sort((a, b) => a.slot_number - b.slot_number);

  const daySet = new Set<number>();
  for (const s of slots) daySet.add(s.day_of_week);
  for (const e of entries) daySet.add(e.day_of_week);

  const days = Array.from(daySet)
    .sort((a, b) => a - b)
    .filter((d) => dayFilter === null || d === dayFilter);

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
      <table className="min-w-full border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <th className="sticky left-0 z-10 bg-slate-50 px-4 py-3 font-semibold uppercase">Day</th>
            {columns.map((col) => (
              <th
                key={col.slot_number}
                className={`min-w-[155px] border-l border-slate-200 px-3 py-2.5 font-semibold ${
                  col.is_lunch_break ? 'bg-amber-50 text-amber-800' : ''
                }`}
              >
                <div>{col.is_lunch_break ? 'Lunch Break' : `Period ${col.slot_number}`}</div>
                <div className="font-mono text-[11px] font-normal text-slate-500">
                  {col.start_time} – {col.end_time}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {days.map((day) => (
            <tr key={day}>
              <td className="sticky left-0 z-10 bg-white px-4 py-3 font-semibold text-slate-900">
                {DAY_NAMES[day] || `Day ${day}`}
              </td>
              {columns.map((col) => {
                if (col.is_lunch_break) {
                  return (
                    <td
                      key={col.slot_number}
                      className="border-l border-slate-200 bg-amber-50/40 px-3 py-3 text-center text-[11px] font-medium text-amber-700"
                    >
                      LUNCH
                    </td>
                  );
                }

                const cellEntries = entries.filter(
                  (e) => e.day_of_week === day && e.slot_number === col.slot_number,
                );

                return (
                  <td key={col.slot_number} className="border-l border-slate-200 p-2 align-top">
                    {cellEntries.length === 0 ? (
                      <span className="text-[11px] text-slate-300">—</span>
                    ) : (
                      <div className="space-y-1.5">
                        {cellEntries.map((entry) => (
                          <div
                            key={entry.id}
                            className={`rounded-lg border p-2 ${
                              entry.session_type === 'practical'
                                ? 'border-purple-200 bg-purple-50/70'
                                : entry.session_type === 'tutorial'
                                ? 'border-sky-200 bg-sky-50/70'
                                : 'border-indigo-200 bg-indigo-50/60'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-mono font-semibold text-slate-900">
                                {entry.subject_code}
                              </span>
                              <span className="rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-medium uppercase text-slate-700">
                                {entry.session_type}
                              </span>
                            </div>
                            <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-700">
                              {entry.subject_name}
                            </p>
                            <p className="mt-1 text-[11px] font-medium text-slate-800">
                              {entry.faculty_name}
                            </p>
                            <p className="text-[10px] text-slate-500">
                              {entry.section_name}
                              {entry.sub_section_name ? ` (${entry.sub_section_name})` : ''} ·{' '}
                              {entry.classroom_name}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}


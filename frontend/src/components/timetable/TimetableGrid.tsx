import { EmptyState } from '../common/EmptyState';
import type { TimeSlot, TimetableEntry } from '../../types/api';

interface TimetableGridProps {
  slots: TimeSlot[];
  entries: TimetableEntry[];
  dayFilter?: number | null;
  showSectionLabel?: boolean;
  onEmptyCellClick?: (slot: TimeSlot) => void;
  onEntryClick?: (entry: TimetableEntry) => void;
}

const DAY_SHORT: Record<number, string> = {
  0: 'Mo',
  1: 'Tu',
  2: 'We',
  3: 'Th',
  4: 'Fr',
  5: 'Sa',
  6: 'Su',
};

function canMergeEntries(a: TimetableEntry, b: TimetableEntry): boolean {
  if (!a.is_practical_block || !b.is_practical_block) return false;
  if (a.block_group_id && b.block_group_id) {
    return a.block_group_id === b.block_group_id;
  }
  return (
    a.subject_code === b.subject_code &&
    a.faculty === b.faculty &&
    a.classroom === b.classroom &&
    a.section === b.section
  );
}

export function TimetableGrid({
  slots,
  entries,
  dayFilter = null,
  showSectionLabel = false,
  onEmptyCellClick,
  onEntryClick,
}: TimetableGridProps) {
  if (entries.length === 0 && slots.length === 0) {
    return (
      <EmptyState
        title="No timetable entries to display"
        description="Select a generated timetable or adjust your active filters."
      />
    );
  }

  // Derive unique slot columns sorted by slot_number
  const slotMap = new Map<
    number,
    { slot_number: number; start_time: string; end_time: string; is_lunch_break: boolean }
  >();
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

  // Number teaching periods sequentially (1, 2, 3, 4, LUNCH, 5, 6) like aSc Timetables
  let teachingNum = 0;
  const colHeaders = columns.map((col) => {
    if (col.is_lunch_break) {
      return { ...col, label: 'LUNCH' };
    }
    teachingNum += 1;
    return { ...col, label: String(teachingNum) };
  });

  const daySet = new Set<number>();
  for (const s of slots) daySet.add(s.day_of_week);
  for (const e of entries) daySet.add(e.day_of_week);

  const days = Array.from(daySet)
    .sort((a, b) => a - b)
    .filter((d) => dayFilter === null || d === dayFilter);

  return (
    <div className="overflow-x-auto rounded-lg border-2 border-slate-800 bg-white shadow-sm print:overflow-visible print:shadow-none print:break-inside-avoid">
      <table className="min-w-full border-collapse text-slate-900 print:w-full print:table-fixed">
        <thead>
          <tr className="border-b-2 border-slate-800 bg-slate-50">
            <th className="w-20 border-r-2 border-slate-800 px-3 py-2 text-center text-xs font-bold uppercase text-slate-700 print:w-14">
              Day
            </th>
            {colHeaders.map((col) => (
              <th
                key={col.slot_number}
                className={`min-w-[140px] border-r border-slate-400 last:border-r-0 px-2 py-2 text-center print:min-w-0 ${
                  col.is_lunch_break ? 'min-w-[100px] bg-amber-50/60 print:w-20' : ''
                }`}
              >
                <div className="text-base font-bold leading-tight text-slate-900">{col.label}</div>
                <div className="mt-0.5 text-[11px] font-medium text-slate-600">
                  {col.start_time} - {col.end_time}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {days.map((day, dayIdx) => {
            const cells: React.ReactNode[] = [];
            let i = 0;
            while (i < colHeaders.length) {
              const col = colHeaders[i];
              if (col.is_lunch_break) {
                // Merge LUNCH vertically across all days for a clean aSc look
                if (dayIdx === 0) {
                  cells.push(
                    <td
                      key={`lunch-${day}-${col.slot_number}`}
                      rowSpan={days.length}
                      className="border-r border-slate-400 last:border-r-0 bg-amber-50/30 px-2 py-3 text-center align-middle text-xs font-semibold tracking-widest text-amber-800"
                    >
                      LUNCH
                    </td>,
                  );
                }
                i += 1;
                continue;
              }

              const cellEntries = entries.filter(
                (e) => e.day_of_week === day && e.slot_number === col.slot_number,
              );

              // Check horizontal merge for consecutive practical block in single-entry cells
              let span = 1;
              if (cellEntries.length === 1 && cellEntries[0].is_practical_block) {
                while (i + span < colHeaders.length) {
                  const nextCol = colHeaders[i + span];
                  if (nextCol.is_lunch_break) break;
                  const nextEntries = entries.filter(
                    (e) => e.day_of_week === day && e.slot_number === nextCol.slot_number,
                  );
                  if (nextEntries.length === 1 && canMergeEntries(cellEntries[0], nextEntries[0])) {
                    span += 1;
                  } else {
                    break;
                  }
                }
              }

              const matchingSlot = slots.find(
                (s) => s.day_of_week === day && s.slot_number === col.slot_number,
              );

              cells.push(
                <td
                  key={`${day}-${col.slot_number}`}
                  colSpan={span}
                  className="h-24 border-r border-slate-400 last:border-r-0 p-2 align-middle print:h-16 print:p-1"
                >
                  {cellEntries.length === 0 ? (
                    onEmptyCellClick && matchingSlot ? (
                      <button
                        type="button"
                        onClick={() => onEmptyCellClick(matchingSlot)}
                        className="group flex h-full min-h-[72px] w-full items-center justify-center rounded border border-dashed border-transparent text-xs text-slate-300 transition hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-600 print:border-0"
                      >
                        <span className="group-hover:hidden">—</span>
                        <span className="hidden font-medium group-hover:inline print:hidden">
                          + Assign
                        </span>
                      </button>
                    ) : (
                      <div className="text-center text-xs text-slate-300">—</div>
                    )
                  ) : (
                    <div className={cellEntries.length > 1 ? 'space-y-2' : 'h-full'}>
                      {cellEntries.map((entry) => (
                        <div
                          key={entry.id}
                          role={onEntryClick ? 'button' : undefined}
                          tabIndex={onEntryClick ? 0 : undefined}
                          onClick={onEntryClick ? () => onEntryClick(entry) : undefined}
                          onKeyDown={
                            onEntryClick
                              ? (ev) => {
                                  if (ev.key === 'Enter' || ev.key === ' ') {
                                    ev.preventDefault();
                                    onEntryClick(entry);
                                  }
                                }
                              : undefined
                          }
                          title={onEntryClick ? 'Click to edit or remove class' : undefined}
                          className={`flex h-full min-h-[76px] flex-col justify-between print:min-h-[54px] ${
                            cellEntries.length > 1
                              ? 'rounded border border-slate-200 bg-slate-50/70 p-1.5'
                              : ''
                          } ${
                            onEntryClick
                              ? 'cursor-pointer rounded transition hover:bg-indigo-50/60 hover:ring-1 hover:ring-indigo-300 print:cursor-default print:hover:bg-transparent print:hover:ring-0'
                              : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-slate-700 print:text-[10px]">
                            <span>{entry.classroom_name}</span>
                            {showSectionLabel && (
                              <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                                {entry.section_name}
                                {entry.sub_section_name ? ` (${entry.sub_section_name})` : ''}
                              </span>
                            )}
                          </div>
                          <div className="my-1 text-center print:my-0.5">
                            <span className="text-xs font-bold leading-snug text-slate-900 print:text-[10px] print:leading-tight">
                              {entry.subject_name} ({entry.subject_code})
                            </span>
                          </div>
                          <div className="text-right text-[11px] font-medium text-slate-700 print:text-[10px]">
                            {entry.faculty_name}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </td>,
              );
              i += span;
            }

            return (
              <tr key={day} className="border-b border-slate-400 last:border-b-0 break-inside-avoid">
                <td className="border-r-2 border-slate-800 bg-slate-50/60 px-3 py-4 text-center text-xl font-bold text-slate-900 print:px-2 print:py-2 print:text-base">
                  {DAY_SHORT[day] ?? `D${day}`}
                </td>
                {cells}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

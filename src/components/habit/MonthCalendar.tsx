import { useState } from 'react';
import { isSlip } from '../../domain/avoid';
import { isDone, isDue, isSkipped, progress, type Habit, type HabitLog } from '../../domain/habit';
import { formatDate, startOfMonth, type LocalDate, type WeekStart } from '../../domain/localDate';
import { formatNumber } from '../habitText';
import { MonthGrid } from '../MonthGrid';
import styles from './MonthCalendar.module.css';

interface Props {
  habit: Habit;
  log: HabitLog;
  today: LocalDate;
  weekStart: WeekStart;
  /** Whether a tap skips the day. Days that are not due have nothing to skip. */
  skipping: boolean;
  onPick: (date: LocalDate) => void;
}

export function MonthCalendar({ habit, log, today, weekStart, skipping, onPick }: Props) {
  const [month, setMonth] = useState(() => startOfMonth(today));

  return (
    <MonthGrid month={month} today={today} weekStart={weekStart} onMonth={setMonth}>
      {(date, className) => {
        const entry = log.get(date);
        // Nothing was being avoided yet.
        const isBefore = !!habit.avoid && date < habit.createdOn;
        const state = isSkipped(entry) ? 'skipped' : isDone(entry) ? 'done' : progress(entry) > 0 ? 'partial' : isDue(habit, date) && !isBefore ? 'empty' : 'off';
        const detail = state === 'skipped' ? ', skipped' : isSlip(entry) ? ', slipped' : entry && habit.kind === 'amount' ? `, ${formatNumber(entry.value)} ${habit.unit}` : '';
        return (
          <button key={date} type="button" className={`${className} ${styles.day}`} data-state={state} data-today={date === today || undefined}
            disabled={date > today || isBefore || (skipping && state === 'off')} aria-pressed={state === 'done'} onClick={() => onPick(date)}
            aria-label={`${formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}${detail}`}>
            <span>{Number(date.slice(8))}</span>
          </button>
        );
      }}
    </MonthGrid>
  );
}

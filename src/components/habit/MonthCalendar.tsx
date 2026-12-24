import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { isDone, isDue, isSkipped, progress, type Habit, type HabitLog } from '../../domain/habit';
import { addDays, addMonths, daysBetween, eachDay, formatDate, startOfMonth, startOfWeek, weekdaysFrom, type LocalDate, type WeekStart } from '../../domain/localDate';
import { formatNumber, weekdayName } from '../habitText';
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
  const next = addMonths(month, 1);
  const blanks = daysBetween(startOfWeek(month, weekStart), month);

  return (
    <>
      <div className={styles.head}>
        <button type="button" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}><ChevronLeft size={18} aria-hidden /></button>
        <h2 aria-live="polite">{formatDate(month, { month: 'long', year: 'numeric' })}</h2>
        <button type="button" aria-label="Next month" disabled={next > today} onClick={() => setMonth(next)}><ChevronRight size={18} aria-hidden /></button>
      </div>
      <div className={styles.grid}>
        {weekdaysFrom(weekStart).map((day) => <span key={day} className={styles.weekday} aria-hidden>{weekdayName(day, 'narrow')}</span>)}
        {Array.from({ length: blanks }, (_, i) => <span key={`blank-${i}`} />)}
        {eachDay(month, addDays(next, -1)).map((date) => {
          const entry = log.get(date);
          const state = isSkipped(entry) ? 'skipped' : isDone(entry) ? 'done' : progress(entry) > 0 ? 'partial' : isDue(habit, date) ? 'empty' : 'off';
          const detail = state === 'skipped' ? ', skipped' : entry && habit.kind === 'amount' ? `, ${formatNumber(entry.value)} ${habit.unit}` : '';
          return (
            <button key={date} type="button" className={styles.day} data-state={state} data-today={date === today || undefined}
              disabled={date > today || (skipping && state === 'off')} aria-pressed={state === 'done'} onClick={() => onPick(date)}
              aria-label={`${formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}${detail}`}>
              <span>{Number(date.slice(8))}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}

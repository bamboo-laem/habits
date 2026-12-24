import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { isDone, isDue, progress, type Habit, type HabitLog } from '../../domain/habit';
import { addDays, addMonths, daysBetween, eachDay, formatDate, startOfMonth, startOfWeek, weekdaysFrom, type LocalDate, type WeekStart } from '../../domain/localDate';
import { formatNumber, weekdayName } from '../habitText';
import styles from './MonthCalendar.module.css';

interface Props {
  habit: Habit;
  log: HabitLog;
  today: LocalDate;
  weekStart: WeekStart;
  onPick: (date: LocalDate) => void;
}

export function MonthCalendar({ habit, log, today, weekStart, onPick }: Props) {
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
          const state = isDone(entry) ? 'done' : progress(entry) > 0 ? 'partial' : isDue(habit, date) ? 'empty' : 'off';
          const amount = entry && habit.kind === 'amount' ? `, ${formatNumber(entry.value)} ${habit.unit}` : '';
          return (
            <button key={date} type="button" className={styles.day} data-state={state} data-today={date === today || undefined}
              disabled={date > today} aria-pressed={state === 'done'} onClick={() => onPick(date)}
              aria-label={`${formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}${amount}`}>
              <span>{Number(date.slice(8))}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { useLogsBetween } from '../../app/LogsContext';
import { MonthGrid } from '../../components/MonthGrid';
import { Sheet, useCloseSheet } from '../../components/Sheet';
import { dueHabits } from '../../domain/due';
import { isDone, progress, type Habit, type Logs } from '../../domain/habit';
import { addDays, addMonths, formatDate, localDate, startOfMonth, type LocalDate, type WeekStart } from '../../domain/localDate';
import styles from './ChooseDaySheet.module.css';

interface Props {
  habits: Habit[];
  day: LocalDate;
  today: LocalDate;
  earliest: LocalDate;
  weekStart: WeekStart;
  onPick: (day: LocalDate) => void;
}

/** For days too far back to swipe to: a month at a time, or any month of any year. */
export function ChooseDaySheet({ onClose, ...props }: Props & { onClose: () => void }) {
  return <Sheet title="Go to a day" onClose={onClose} short><Calendar {...props} /></Sheet>;
}

function Calendar({ habits, day, today, earliest, weekStart, onPick }: Props) {
  const close = useCloseSheet();
  const [month, setMonth] = useState(() => startOfMonth(day));
  const [choosingMonth, setChoosingMonth] = useState(false);
  const logs = useLogsBetween(month, addDays(addMonths(month, 1), -1));
  const pick = (date: LocalDate) => { onPick(date); close(); };

  return (
    <>
      <div className={styles.calendar}>
        {choosingMonth ? (
          <Months month={month} today={today} earliest={earliest} onPick={(chosen) => { setMonth(chosen); setChoosingMonth(false); }} />
        ) : (
          <MonthGrid month={month} today={today} weekStart={weekStart} onMonth={setMonth} onTitle={() => setChoosingMonth(true)}>
            {(date, className) => {
              const { state, done, of } = howWas(date, habits, logs, weekStart);
              return (
                <button key={date} type="button" className={`${className} ${styles.day}`} data-state={state}
                  aria-pressed={date === day} disabled={date > today || date < earliest} onClick={() => pick(date)}
                  aria-label={`${formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}, ${done} of ${of} done`}>
                  <span>{Number(date.slice(8))}</span>
                </button>
              );
            }}
          </MonthGrid>
        )}
      </div>
      <button type="button" className={`button ${styles.today}`} onClick={() => pick(today)}>Go to today</button>
    </>
  );
}

function howWas(date: LocalDate, habits: Habit[], logs: Logs | undefined, weekStart: WeekStart) {
  const due = logs ? dueHabits(habits, logs, date, weekStart) : [];
  const entries = due.map(({ id }) => logs!.get(id)?.get(date));
  const done = entries.filter(isDone).length;
  const state = due.length === 0 ? 'off' : done === due.length ? 'done' : entries.some((entry) => progress(entry) > 0) ? 'partial' : 'empty';
  return { state, done, of: due.length };
}

const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));

function Months({ month, today, earliest, onPick }: { month: LocalDate; today: LocalDate; earliest: LocalDate; onPick: (month: LocalDate) => void }) {
  const [year, setYear] = useState(Number(month.slice(0, 4)));
  return (
    <>
      <div className={styles.years}>
        <button type="button" aria-label="Previous year" disabled={year <= Number(earliest.slice(0, 4))} onClick={() => setYear(year - 1)}><ChevronLeft size={18} aria-hidden /></button>
        <h2 aria-live="polite">{year}</h2>
        <button type="button" aria-label="Next year" disabled={year >= Number(today.slice(0, 4))} onClick={() => setYear(year + 1)}><ChevronRight size={18} aria-hidden /></button>
      </div>
      <div className={styles.months}>
        {MONTHS.map((number) => {
          const first = localDate(`${year}-${number}-01`);
          return (
            <button key={number} type="button" aria-pressed={first === month} disabled={first > today || first < startOfMonth(earliest)}
              aria-label={formatDate(first, { month: 'long', year: 'numeric' })} onClick={() => onPick(first)}>{formatDate(first, { month: 'short' })}</button>
          );
        })}
      </div>
    </>
  );
}

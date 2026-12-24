import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { addDays, addMonths, daysBetween, eachDay, formatDate, startOfWeek, weekdaysFrom, type LocalDate, type WeekStart } from '../domain/localDate';
import { weekdayName } from './habitText';
import styles from './MonthGrid.module.css';

interface Props {
  /** The first day of the month. */
  month: LocalDate;
  today: LocalDate;
  weekStart: WeekStart;
  onMonth: (month: LocalDate) => void;
  /** Makes the month's name a button. */
  onTitle?: () => void;
  /** Draws one day, with the class name it is given on its button. */
  children: (date: LocalDate, className: string) => ReactNode;
}

/** A month of days under their weekdays, with the way to the months around it. */
export function MonthGrid({ month, today, weekStart, onMonth, onTitle, children }: Props) {
  const next = addMonths(month, 1);
  const blanks = daysBetween(startOfWeek(month, weekStart), month);
  const name = formatDate(month, { month: 'long', year: 'numeric' });

  return (
    <>
      <div className={styles.head}>
        <button type="button" aria-label="Previous month" onClick={() => onMonth(addMonths(month, -1))}><ChevronLeft size={18} aria-hidden /></button>
        <h2 aria-live="polite">{onTitle ? <button type="button" className={styles.title} onClick={onTitle}>{name}<ChevronRight size={16} aria-hidden /></button> : name}</h2>
        <button type="button" aria-label="Next month" disabled={next > today} onClick={() => onMonth(next)}><ChevronRight size={18} aria-hidden /></button>
      </div>
      <div className={styles.grid}>
        {weekdaysFrom(weekStart).map((day) => <span key={day} className={styles.weekday} aria-hidden>{weekdayName(day, 'narrow')}</span>)}
        {Array.from({ length: blanks }, (_, i) => <span key={`blank-${i}`} />)}
        {eachDay(month, addDays(next, -1)).map((date) => children(date, styles.day!))}
      </div>
    </>
  );
}

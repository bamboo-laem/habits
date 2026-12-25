import { memo } from 'react';
import { isDone, isSkipped, progress, type HabitLog } from '../../domain/habit';
import { daysBetween, eachDay, formatDate, startOfWeek, type LocalDate, type WeekStart } from '../../domain/localDate';
import { plural } from '../habitText';
import styles from './YearGrid.module.css';

const CELL = 10;
const PITCH = 12;

const DASH = 3;

const dash = (x: number, y: number) => `M${x} ${y + (CELL - DASH) / 2}h${CELL}v${DASH}h${-CELL}z`;
const square = (x: number, y: number) => `M${x} ${y}h${CELL}v${CELL}h${-CELL}z`;

interface YearProps {
  /** About a year apart. The first need not start a week. */
  from: LocalDate;
  to: LocalDate;
  weekStart: WeekStart;
}

/** Every day with its place in columns of one week. */
function layOut({ from, to, weekStart }: YearProps) {
  const blanks = daysBetween(startOfWeek(from, weekStart), from);
  const days = eachDay(from, to).map((day, i) => ({ day, week: Math.floor((blanks + i) / 7), row: (blanks + i) % 7 }));
  return { days, weeks: days.at(-1)!.week + 1 };
}

/** The names of the months, above the columns in which they begin. */
export const YearMonths = memo(function YearMonths(props: YearProps) {
  const { days, weeks } = layOut(props);
  // Every second month, because that is what fits. One that has just begun has no room for its name.
  const months = days.filter(({ day, week }) => day.endsWith('-01') && Number(day.slice(5, 7)) % 2 === 1 && week < weeks - 4);
  return (
    <p className={styles.months} aria-hidden>
      {months.map(({ day, week }) => <span key={day} style={{ left: `${(week / weeks) * 100}%` }}>{formatDate(day, { month: 'short' })}</span>)}
    </p>
  );
});

/** A square for each day of a year. Days that look the same share a path, so it is four shapes, not hundreds. */
export const YearGrid = memo(function YearGrid({ log, label, ...year }: YearProps & { log: HabitLog; label: string }) {
  const { days, weeks } = layOut(year);
  const shapes = { empty: '', partial: '', done: '', skipped: '' };
  for (const { day, week, row } of days) {
    const entry = log.get(day);
    const share = progress(entry);
    if (isSkipped(entry)) shapes.skipped += dash(week * PITCH, row * PITCH);
    else shapes[share === 1 ? 'done' : share > 0 ? 'partial' : 'empty'] += square(week * PITCH, row * PITCH);
  }
  const done = days.filter(({ day }) => isDone(log.get(day))).length;

  return (
    <svg className={styles.year} viewBox={`0 0 ${weeks * PITCH} ${7 * PITCH}`} role="img" aria-label={`${plural(done, 'day')} done ${label}`}>
      <path className={styles.empty} d={shapes.empty} />
      <path className={styles.partial} d={shapes.partial} />
      <path className={styles.done} d={shapes.done} />
      <path className={styles.skipped} d={shapes.skipped} />
    </svg>
  );
});

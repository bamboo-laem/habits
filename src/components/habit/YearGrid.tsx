import { memo } from 'react';
import { isDone, isSkipped, progress, type HabitLog } from '../../domain/habit';
import { addDays, eachDay, formatDate, startOfWeek, type LocalDate, type WeekStart } from '../../domain/localDate';
import { plural } from '../habitText';
import styles from './YearGrid.module.css';

const WEEKS = 53;
const CELL = 10;
const PITCH = 12;

const DASH = 3;

const dash = (x: number, y: number) => `M${x} ${y + (CELL - DASH) / 2}h${CELL}v${DASH}h${-CELL}z`;
const square = (x: number, y: number) => `M${x} ${y}h${CELL}v${CELL}h${-CELL}z`;

/** A year with one column per week. Days that look the same share a path, so it is four shapes, not hundreds. */
export const YearGrid = memo(function YearGrid({ log, today, weekStart }: { log: HabitLog; today: LocalDate; weekStart: WeekStart }) {
  const days = eachDay(addDays(startOfWeek(today, weekStart), -7 * (WEEKS - 1)), today);
  const shapes = { empty: '', partial: '', done: '', skipped: '' };
  const months: { week: number; name: string }[] = [];
  days.forEach((day, i) => {
    const week = Math.floor(i / 7);
    const share = progress(log.get(day));
    if (isSkipped(log.get(day))) shapes.skipped += dash(week * PITCH, (i % 7) * PITCH);
    else shapes[share === 1 ? 'done' : share > 0 ? 'partial' : 'empty'] += square(week * PITCH, (i % 7) * PITCH);
    // Every second month, because that is what fits. One that has just begun has no room for its name.
    if (day.endsWith('-01') && Number(day.slice(5, 7)) % 2 === 1 && week < WEEKS - 4) months.push({ week, name: formatDate(day, { month: 'short' }) });
  });
  const done = days.filter((day) => isDone(log.get(day))).length;

  return (
    <div role="img" aria-label={`${plural(done, 'day')} done in the past year`}>
      <p className={styles.months}>{months.map(({ week, name }) => <span key={week} style={{ left: `${(week / WEEKS) * 100}%` }}>{name}</span>)}</p>
      <svg className={styles.year} viewBox={`0 0 ${WEEKS * PITCH} ${7 * PITCH}`}>
        <path className={styles.empty} d={shapes.empty} />
        <path className={styles.partial} d={shapes.partial} />
        <path className={styles.done} d={shapes.done} />
        <path className={styles.skipped} d={shapes.skipped} />
      </svg>
    </div>
  );
});

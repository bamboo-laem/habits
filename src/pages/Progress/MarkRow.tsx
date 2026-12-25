import { memo } from 'react';
import { usePalette } from '../../app/usePalette';
import { plural } from '../../components/habitText';
import { waveStyle } from '../../components/waveColor';
import { scheduleOn, type Habit } from '../../domain/habit';
import type { LocalDate } from '../../domain/localDate';
import type { Period } from '../../domain/period';
import styles from './ProgressPage.module.css';

export const MARKS = { done: 'Done', part: 'Part', missed: 'Not done', skipped: 'Skipped', off: 'Not due' };
export type Mark = keyof typeof MARKS;

export interface Column {
  day: LocalDate;
  className: string;
}

interface Props {
  habit: Habit;
  columns: Column[];
  /** One for each column. Undefined while loading. */
  marks: Mark[] | undefined;
  period: Period;
  onOpenHabit: (habit: Habit) => void;
  onOpenDay: (day: LocalDate) => void;
}

const isSameRow = (a: Props, b: Props) =>
  a.habit === b.habit && a.columns === b.columns && a.period === b.period && a.onOpenDay === b.onOpenDay && a.marks?.join() === b.marks?.join();

/** The name opens the habit, and a mark opens its day. In a month the marks are too thin for that, and open the habit. */
export const MarkRow = memo(function MarkRow({ habit, columns, marks, period, onOpenHabit, onOpenDay }: Props) {
  const palette = usePalette();
  const count = (wanted: Mark) => marks?.filter((mark) => mark === wanted).length ?? 0;
  const done = count('done');
  const skipped = count('skipped');
  const schedule = scheduleOn(habit, columns.at(-1)!.day);
  const due = schedule.type === 'weekly' ? schedule.times : columns.length - count('off') - skipped;
  const total = { week: due > 0 ? `${done}/${due}` : '', twoWeeks: null, month: String(done), year: null }[period];
  return (
    <div className={styles.line} style={waveStyle(palette, habit.wave)}>
      <button type="button" className={styles.name} aria-label={`Open ${habit.name}`} onClick={() => onOpenHabit(habit)}><span>{habit.name}</span></button>
      {/* Too narrow to be buttons of their own. The dates above do the same, at full size. */}
      <div className={styles.marks} role="img" aria-label={`${plural(done, 'day')} done of ${columns.length}${skipped ? `, ${skipped} skipped` : ''}`}
        onClick={(e) => {
          if (period === 'month') return onOpenHabit(habit);
          const { day } = (e.target as Element).closest<HTMLElement>('[data-day]')?.dataset ?? {};
          if (day) onOpenDay(day as LocalDate);
        }}>
        {columns.map(({ day, className }, i) => (
          <i key={day} className={className} data-day={day}>{marks && <i className={`${styles.mark} ${styles[marks[i]!]}`} />}</i>
        ))}
      </div>
      {total !== null && <span className={styles.total} aria-hidden>{marks && total}</span>}
    </div>
  );
}, isSameRow);

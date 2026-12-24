import { memo } from 'react';
import { usePalette } from '../../app/usePalette';
import { plural } from '../../components/habitText';
import { waveStyle } from '../../components/waveColor';
import type { Habit } from '../../domain/habit';
import type { LocalDate } from '../../domain/localDate';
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
  onOpenHabit: (habit: Habit) => void;
  onOpenDay: (day: LocalDate) => void;
}

const isSameRow = (a: Props, b: Props) =>
  a.habit === b.habit && a.columns === b.columns && a.onOpenDay === b.onOpenDay && a.marks?.join() === b.marks?.join();

/** The name opens the habit, and a mark opens its day. */
export const MarkRow = memo(function MarkRow({ habit, columns, marks, onOpenHabit, onOpenDay }: Props) {
  const palette = usePalette();
  const count = (wanted: Mark) => marks?.filter((mark) => mark === wanted).length ?? 0;
  const skipped = count('skipped');
  return (
    <div className={styles.line} style={waveStyle(palette, habit.wave)}>
      <button type="button" className={styles.name} aria-label={`Open ${habit.name}`} onClick={() => onOpenHabit(habit)}><span>{habit.name}</span></button>
      {/* Too narrow to be buttons of their own. The dates above do the same, at full size. */}
      <div className={styles.marks} role="img" aria-label={`${plural(count('done'), 'day')} done of ${columns.length}${skipped ? `, ${skipped} skipped` : ''}`}
        onClick={(e) => {
          const { day } = (e.target as Element).closest<HTMLElement>('[data-day]')?.dataset ?? {};
          if (day) onOpenDay(day as LocalDate);
        }}>
        {columns.map(({ day, className }, i) => (
          <i key={day} className={className} data-day={day}>{marks && <i className={`${styles.mark} ${styles[marks[i]!]}`} />}</i>
        ))}
      </div>
    </div>
  );
}, isSameRow);

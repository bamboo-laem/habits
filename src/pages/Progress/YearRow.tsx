import { memo } from 'react';
import { usePalette } from '../../app/usePalette';
import { YearGrid } from '../../components/habit/YearGrid';
import { plural } from '../../components/habitText';
import { waveStyle } from '../../components/waveColor';
import { doneBetween, EMPTY_LOG, type Habit, type HabitLog } from '../../domain/habit';
import type { WeekStart } from '../../domain/localDate';
import type { Range } from '../../domain/period';
import styles from './ProgressPage.module.css';

interface Props {
  habit: Habit;
  /** Null while loading. */
  log: HabitLog | null;
  range: Range;
  weekStart: WeekStart;
  onOpenHabit: (habit: Habit) => void;
}

/** A habit's whole year. Its days are too small to tap, so all of it opens the habit. */
export const YearRow = memo(function YearRow({ habit, log, range: { from, to }, weekStart, onOpenHabit }: Props) {
  const palette = usePalette();
  return (
    <button type="button" className={styles.yearRow} style={waveStyle(palette, habit.wave)} aria-label={`Open ${habit.name}`} onClick={() => onOpenHabit(habit)}>
      <span className={styles.yearName}><span>{habit.name}</span>{log && <span className="muted">{plural(doneBetween(log, from, to), 'day')}</span>}</span>
      <YearGrid log={log ?? EMPTY_LOG} from={from} to={to} weekStart={weekStart} label={`in ${from.slice(0, 4)}`} />
    </button>
  );
});

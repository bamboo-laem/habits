import { Check, Minus, Plus } from 'lucide-react';
import { memo } from 'react';
import { useApp } from '../../app/AppContext';
import { useStatus } from '../../app/useLogs';
import { usePalette } from '../../app/usePalette';
import { HabitIcon } from '../../components/HabitIcon';
import { HabitName } from '../../components/HabitName';
import { formatNumber } from '../../components/habitText';
import { useSheets } from '../../components/Sheets';
import { statusText } from '../../components/statusText';
import { waveStyle } from '../../components/waveColor';
import { isDone, isSkipped, type Entry, type Habit, type HabitLog } from '../../domain/habit';
import type { LocalDate, WeekStart } from '../../domain/localDate';
import styles from './HabitRow.module.css';

interface Props {
  habit: Habit;
  /** The recent weeks. */
  log: HabitLog;
  /** What was logged on the day. */
  entry: Entry | undefined;
  day: LocalDate;
  today: LocalDate;
  weekStart: WeekStart;
  /** Which part of the list it is in. */
  group: string;
  onAmount: (id: string) => void;
}

/** The name opens the habit. The lamp logs it. */
export const HabitRow = memo(function HabitRow({ habit, log, entry, day, today, weekStart, group, onAmount }: Props) {
  const { service, run } = useApp();
  const palette = usePalette();
  const { openHabit } = useSheets();
  const going = statusText(useStatus(habit, log, today, weekStart), habit, today);
  const { id, name, cue, kind, unit, step, target } = habit;
  const done = isDone(entry);
  const skipped = isSkipped(entry);
  const cueId = cue ? `cue-${id}` : undefined;
  const status = skipped ? 'Skipped' : going;
  const isCheck = kind === 'check';
  const amount = skipped ? 'Skipped' : `${formatNumber(entry?.value ?? 0)} of ${formatNumber(entry?.target ?? target)} ${unit}`;

  function tap() {
    if (isCheck) void run(service.toggle(habit, day));
    // A full amount opens its sheet, so that a tap cannot overshoot.
    else if (done) onAmount(id);
    else void run(service.addStep(habit, day));
  }

  return (
    <div className={`${styles.row} ${done ? styles.lit : ''} ${skipped ? styles.skipped : ''}`} style={waveStyle(palette, habit.wave)} data-id={id} data-glide data-group={group}>
      <button type="button" className={styles.open} aria-label={`Open ${name}`} aria-describedby={cueId} onClick={() => openHabit(habit, day)}>
        <HabitIcon name={habit.icon} size={18} /><HabitName cue={cue} cueId={cueId}>{name}</HabitName>
      </button>
      <button type="button" className={styles.log} aria-pressed={isCheck ? done : undefined} onClick={tap}
        aria-label={isCheck ? `${name}, ${status}` : `${name}, ${amount}. ${done ? 'Change amount' : `Add ${formatNumber(step)}`}`}>
        <span className="muted">{isCheck || done ? status : amount}</span>
        <span className={styles.lamp}>
          {done && <Check size={15} strokeWidth={2.8} aria-hidden />}
          {skipped && <Minus size={15} strokeWidth={2.8} aria-hidden />}
          {!done && !skipped && !isCheck && <Plus size={15} strokeWidth={2.4} aria-hidden />}
        </span>
      </button>
    </div>
  );
});

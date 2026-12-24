import { Check, Plus } from 'lucide-react';
import { memo } from 'react';
import { useApp } from '../../app/AppContext';
import { useStatus } from '../../app/useLogs';
import { HabitIcon } from '../../components/HabitIcon';
import { HabitName } from '../../components/HabitName';
import { formatNumber } from '../../components/habitText';
import { useSheets } from '../../components/Sheets';
import { statusText } from '../../components/statusText';
import { waveStyle } from '../../components/waveColor';
import { isDone, type Entry, type Habit, type HabitLog } from '../../domain/habit';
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
  const { openHabit } = useSheets();
  const status = statusText(useStatus(habit, log, today, weekStart), habit, today);
  const { id, name, kind, unit, step, target } = habit;
  const done = isDone(entry);
  const isCheck = kind === 'check';
  const amount = `${formatNumber(entry?.value ?? 0)} of ${formatNumber(entry?.target ?? target)} ${unit}`;

  function tap() {
    if (isCheck) void run(service.toggle(habit, day));
    // A full amount opens its sheet, so that a tap cannot overshoot.
    else if (done) onAmount(id);
    else void run(service.addStep(habit, day));
  }

  return (
    <div className={`${styles.row} ${done ? styles.lit : ''}`} style={waveStyle(habit.wave)} data-id={id} data-glide data-group={group}>
      <button type="button" className={styles.open} aria-label={`Open ${name}`} onClick={() => openHabit(habit)}>
        <HabitIcon name={habit.icon} size={18} /><HabitName>{name}</HabitName>
      </button>
      <button type="button" className={styles.log} aria-pressed={isCheck ? done : undefined} onClick={tap}
        aria-label={isCheck ? `${name}, ${status}` : `${name}, ${amount}. ${done ? 'Change amount' : `Add ${formatNumber(step)}`}`}>
        <span className="muted">{isCheck || done ? status : amount}</span>
        <span className={styles.lamp}>
          {done && <Check size={15} strokeWidth={2.8} aria-hidden />}
          {!done && !isCheck && <Plus size={15} strokeWidth={2.4} aria-hidden />}
        </span>
      </button>
    </div>
  );
});

import { Check, Minus, X } from 'lucide-react';
import { memo, type CSSProperties } from 'react';
import { useApp } from '../../app/AppContext';
import { useStatus } from '../../app/useLogs';
import { usePalette } from '../../app/usePalette';
import { HabitIcon } from '../../components/HabitIcon';
import { HabitName } from '../../components/HabitName';
import { formatNumber } from '../../components/habitText';
import { useSheets } from '../../components/Sheets';
import { statusText } from '../../components/statusText';
import { waveStyle } from '../../components/waveColor';
import { isSlip } from '../../domain/avoid';
import { isDone, isSkipped, progress, type Entry, type Habit, type HabitLog } from '../../domain/habit';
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

/** The name opens the habit, and the lamp logs it. An amount can also be set exactly, by its number. */
export const HabitRow = memo(function HabitRow({ habit, log, entry, day, today, weekStart, group, onAmount }: Props) {
  const { service, run } = useApp();
  const palette = usePalette();
  const { openHabit } = useSheets();
  const going = statusText(useStatus(habit, log, today, weekStart), habit, today);
  const { id, name, cue, kind, unit, target } = habit;
  const done = isDone(entry);
  const skipped = isSkipped(entry);
  const slipped = isSlip(entry);
  const cueId = cue ? `cue-${id}` : undefined;
  const status = skipped ? 'Skipped' : slipped ? (day === today ? 'Slipped today' : 'Slipped') : going;
  const isCheck = kind === 'check';
  const amount = skipped ? 'Skipped' : `${formatNumber(entry?.value ?? 0)} of ${formatNumber(entry?.target ?? target)} ${unit}`;

  function tap() {
    if (isCheck) void run(service.toggle(habit, day));
    // The whole goal at once. A tap on a full amount is to correct it.
    else if (done) onAmount(id);
    else void run(service.finish(habit, day));
  }
  const lamp = (
    <span className={`${styles.lamp} ${!isCheck && !done && !skipped ? styles.ring : ''}`} style={{ '--share': progress(entry) } as CSSProperties}>
      {done && <Check size={15} strokeWidth={2.8} aria-hidden />}
      {skipped && <Minus size={15} strokeWidth={2.8} aria-hidden />}
      {slipped && <X size={14} strokeWidth={2.6} aria-hidden />}
    </span>
  );

  return (
    <div className={`${styles.row} ${done ? styles.lit : ''} ${skipped ? styles.skipped : ''} ${slipped ? styles.slipped : ''}`} style={waveStyle(palette, habit.wave)} data-id={id} data-glide data-group={group}>
      <button type="button" className={styles.open} aria-label={`Open ${name}`} aria-describedby={cueId} onClick={() => openHabit(habit, day)}>
        <HabitIcon name={habit.icon} size={18} /><HabitName cue={cue} cueId={cueId}>{name}</HabitName>
      </button>
      {isCheck ? (
        <button type="button" className={styles.log} aria-pressed={done} aria-label={`${name}, ${status}`} onClick={tap}>
          <span className="muted">{status}</span>{lamp}
        </button>
      ) : (
        <div className={styles.log}>
          <button type="button" className={`muted ${styles.number}`} aria-label={`Set the amount for ${name}, ${amount}`} onClick={() => onAmount(id)}>{done ? status : amount}</button>
          <button type="button" className={styles.finish} aria-label={`${name}, ${amount}. ${done ? 'Change amount' : 'Finish'}`} onClick={tap}>{lamp}</button>
        </div>
      )}
    </div>
  );
});

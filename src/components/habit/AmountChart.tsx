import { memo } from 'react';
import { isDone, type Habit, type HabitLog } from '../../domain/habit';
import { addDays, eachDay, formatDate, type LocalDate } from '../../domain/localDate';
import { formatNumber } from '../habitText';
import styles from './AmountChart.module.css';

const DAYS = 30;

/** A thin bar for each day, against the goal as a dashed line. */
export const AmountChart = memo(function AmountChart({ habit, log, today }: { habit: Habit; log: HabitLog; today: LocalDate }) {
  const first = addDays(today, 1 - DAYS);
  const days = eachDay(first, today).map((date) => ({ date, entry: log.get(date) }));
  const total = days.reduce((sum, { entry }) => sum + (entry?.value ?? 0), 0);
  const most = Math.max(habit.target, ...days.map(({ entry }) => entry?.value ?? 0));
  const goal = 1 - habit.target / most;

  return (
    <>
      <svg className={styles.chart} viewBox={`0 0 ${DAYS} 1`} preserveAspectRatio="none" role="img"
        aria-label={`${formatNumber(total)} ${habit.unit} in the last ${DAYS} days`}>
        <line className={styles.target} x1={0} x2={DAYS} y1={goal} y2={goal} />
        {days.map(({ date, entry }, i) => entry && (
          <rect key={date} className={isDone(entry) ? styles.met : styles.below} x={i + 0.28} y={1 - entry.value / most} width={0.44} height={entry.value / most} />
        ))}
      </svg>
      <p className={`muted ${styles.range}`}><span>{formatDate(first, { day: 'numeric', month: 'short' })}</span><span>Today</span></p>
    </>
  );
});

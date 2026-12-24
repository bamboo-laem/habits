import type { WeekdayCount } from '../../domain/stats';
import { weekdayName } from '../habitText';
import styles from './WeekdayBars.module.css';

/** Shows which weekdays tend to slip. */
export function WeekdayBars({ counts }: { counts: WeekdayCount[] }) {
  return (
    <ul className={styles.list}>
      {counts.filter(({ of }) => of > 0).map(({ weekday, done, of }) => (
        <li key={weekday}>
          <span>{weekdayName(weekday, 'short')}</span>
          <span className={styles.bar} aria-hidden><i style={{ width: `${(done / of) * 100}%` }} /></span>
          <span className={styles.count}>{done} of {of}</span>
        </li>
      ))}
    </ul>
  );
}

import { ChevronRight } from 'lucide-react';
import styles from './HabitName.module.css';

/** A habit's name with a quiet arrow, because a tap on it opens the habit. */
export function HabitName({ children }: { children: string }) {
  return <span className={styles.name}><span>{children}</span><ChevronRight size={13} aria-hidden /></span>;
}

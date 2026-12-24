import { ChevronRight } from 'lucide-react';
import styles from './HabitName.module.css';

interface Props {
  children: string;
  /** What the habit follows, if anything. */
  cue?: string;
  cueId?: string;
}

/** A habit's name with a quiet arrow, because a tap on it opens the habit. */
export function HabitName({ children, cue, cueId }: Props) {
  const name = <span className={styles.name}><span>{children}</span><ChevronRight size={13} aria-hidden /></span>;
  return cue ? <span className={styles.cued}>{name}<span id={cueId} className={styles.cue}>{cue}</span></span> : name;
}

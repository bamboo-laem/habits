import { Check } from 'lucide-react';
import type { Habit } from '../domain/habit';
import styles from './CheckList.module.css';
import { HabitIcon } from './HabitIcon';

interface Props {
  habits: Habit[];
  /** Ids. */
  checked: string[];
  onChange: (checked: string[]) => void;
}

/** Habits to choose any number of. */
export function CheckList({ habits, checked, onChange }: Props) {
  return (
    <ul className={styles.list}>
      {habits.map(({ id, name, icon }) => {
        const isChecked = checked.includes(id);
        return (
          <li key={id}>
            <button type="button" className={styles.row} role="checkbox" aria-checked={isChecked}
              onClick={() => onChange(isChecked ? checked.filter((other) => other !== id) : [...checked, id])}>
              <HabitIcon name={icon} size={18} /><span>{name}</span><i>{isChecked && <Check size={14} strokeWidth={3} aria-hidden />}</i>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

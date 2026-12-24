import { useId } from 'react';
import type { Habit } from '../../domain/habit';
import fieldStyles from '../Field.module.css';
import { FieldGroup } from '../FieldGroup';
import { Light } from '../light/Light';
import styles from './WaveField.module.css';

interface Props {
  wave: number;
  /** The other habits, shown as cold lines. */
  others: Habit[];
  onChange: (wave: number) => void;
}

/** Moves a habit's line through the spectrum, which changes its color and its place in every list. */
export function WaveField({ wave, others, onChange }: Props) {
  const id = useId();
  const lines = [...others.map((habit) => ({ id: habit.id, wave: habit.wave, share: 0, off: false })), { id, wave, share: 1, off: false }];
  return (
    <FieldGroup title="Color and place">
      <div>
        <label className={fieldStyles.label} htmlFor={id}>Drag its line to change both</label>
        <div className={styles.field}>
          <Light className={styles.light} lines={lines} full={false} />
          <input id={id} type="range" min={0} max={1} step={0.005} value={wave} onChange={(e) => onChange(Number(e.target.value))} />
        </div>
      </div>
    </FieldGroup>
  );
}

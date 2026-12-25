import { Check } from 'lucide-react';
import styles from './Tick.module.css';

interface Props {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** One choice to switch on or off. */
export const Tick = ({ label, checked, onChange }: Props) => (
  <button type="button" className={styles.tick} role="checkbox" aria-checked={checked} onClick={() => onChange(!checked)}>
    <i>{checked && <Check size={14} strokeWidth={3} aria-hidden />}</i><span>{label}</span>
  </button>
);

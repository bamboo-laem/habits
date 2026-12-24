import { useId } from 'react';
import styles from './Field.module.css';

interface Props {
  label: string;
  value: string;
  error: string | undefined;
  maxLength?: number;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: 'email' | 'date';
  inputMode?: 'decimal' | 'numeric' | 'email';
  autoComplete?: 'email' | 'one-time-code';
  autoCapitalize?: 'none' | 'sentences';
}

/** A labelled text field with its error beside it. */
export function Field({ label, error, onChange, ...input }: Props) {
  const id = useId();
  return (
    <div>
      <label className={styles.label} htmlFor={id}>{label}</label>
      <input id={id} className={styles.input} autoComplete="off" enterKeyHint="done" aria-invalid={!!error} aria-describedby={error && `${id}-error`}
        onChange={(e) => onChange(e.target.value)} {...input} />
      {error && <p id={`${id}-error`} className={styles.error}>{error}</p>}
    </div>
  );
}

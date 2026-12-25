import { Minus, Plus } from 'lucide-react';
import { useId, useState, type CSSProperties } from 'react';
import { useApp } from '../app/AppContext';
import { useToday } from '../app/useToday';
import type { Entry, Habit } from '../domain/habit';
import { formatDate, type LocalDate } from '../domain/localDate';
import { quickAmounts } from '../domain/quickAmounts';
import styles from './AmountSheet.module.css';
import { formatNumber } from './habitText';
import { parseNumber } from './parseNumber';
import { Sheet, useCloseSheet } from './Sheet';

interface Props {
  habit: Habit;
  date: LocalDate;
  entry: Entry | undefined;
  /** The habit's color, as any CSS color. */
  light: string;
  onClose: () => void;
}

/** Saves every change as it is made, so closing the sheet in any way keeps the amount. */
export function AmountSheet({ habit, onClose, ...rest }: Props) {
  return <Sheet title={habit.name} onClose={onClose} short><AmountForm habit={habit} {...rest} /></Sheet>;
}

function AmountForm({ habit, date, entry, light }: Omit<Props, 'onClose'>) {
  const { service, run } = useApp();
  const close = useCloseSheet();
  const today = useToday();
  const hintId = useId();
  // Kept as typed, so "1." is not rewritten while the user is still typing 1.5.
  const [text, setText] = useState(String(entry?.value ?? 0));
  const [failed, setFailed] = useState(false);

  const value = text.trim() === '' ? 0 : parseNumber(text);
  const valid = value >= 0;
  const target = entry?.target ?? habit.target;

  async function change(next: string) {
    setText(next);
    const amount = next.trim() === '' ? 0 : parseNumber(next);
    if (amount >= 0) setFailed(!(await run(service.setAmount(habit, date, amount))));
  }
  const step = (by: number) => void change(String(Math.round(Math.max(0, (valid ? value : 0) + by) * 100) / 100));

  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); if (valid) close(); }}>
      <p className={styles.day}>{date === today ? 'Today' : formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
      <div className={styles.count}>
        <button type="button" aria-label={`Take away ${formatNumber(habit.step)}`} onClick={() => step(-habit.step)}><Minus size={20} aria-hidden /></button>
        <input inputMode="decimal" enterKeyHint="done" autoComplete="off" aria-label={`Amount in ${habit.unit}`} aria-invalid={!valid}
          aria-describedby={hintId} value={text} onChange={(e) => void change(e.target.value)} onFocus={(e) => e.target.select()} />
        <button type="button" aria-label={`Add ${formatNumber(habit.step)}`} onClick={() => step(habit.step)}><Plus size={20} aria-hidden /></button>
      </div>
      <p id={hintId} className={styles.hint} role="status">
        {!valid && <span className={styles.error}>Enter a number, 0 or more.</span>}
        {valid && failed && <span className={styles.error}>That was not saved. Try again.</span>}
        {valid && !failed && <><span className={styles.spoken}>{formatNumber(value)} </span>of {formatNumber(target)} {habit.unit}</>}
      </p>
      <div className={styles.bar} style={{ '--light': light, '--share': valid ? Math.min(1, value / target) : 0 } as CSSProperties} />
      <div className={styles.quick}>
        {quickAmounts(target, habit.step).map((amount) => (
          <button key={amount} type="button" aria-label={`Add ${formatNumber(amount)} more`} onClick={() => step(amount)}>+{formatNumber(amount)}</button>
        ))}
        <button type="button" onClick={() => void change(String(target))}>All {formatNumber(target)}</button>
      </div>
      <button className={`button primary ${styles.done}`}>Done</button>
    </form>
  );
}

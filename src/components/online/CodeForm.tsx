import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Failed } from '../Failed';
import { Field } from '../Field';
import { reasonOf } from './reasonOf';
import styles from './Online.module.css';

interface Props {
  email: string;
  action: string;
  danger?: boolean;
  /** Fails with a reason that is shown. */
  onCode: (code: string) => Promise<void>;
  onResend: () => Promise<void>;
  /** Other things to do instead. */
  children?: ReactNode;
}

const RESEND_AFTER_S = 30;

export function CodeForm({ email, action, danger, onCode, onResend, children }: Props) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(RESEND_AFTER_S);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (wait === 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function submit() {
    if (busy) return;
    if (!/^\d{6,10}$/.test(code)) {
      setError('Type the code from the email. It has only digits.');
      form.current!.querySelector('input')!.focus();
      return;
    }
    setBusy(true);
    setProblem(undefined);
    try {
      await onCode(code);
    } catch (e) {
      setProblem(reasonOf(e));
      setBusy(false);
    }
  }

  async function resend() {
    setWait(RESEND_AFTER_S);
    setProblem(undefined);
    setCode('');
    try {
      await onResend();
    } catch (e) {
      setProblem(reasonOf(e));
    }
  }

  return (
    <form ref={form} className="pinned-form" noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <p className={styles.text}>A code is on its way to <b>{email}</b>. It works for 10 minutes. If you do not see it, look in your spam folder.</p>
      <Field label="Code" value={code} error={error} maxLength={14} inputMode="numeric" autoComplete="one-time-code"
        onChange={(value) => { setCode(value.replace(/\D/g, '')); setError(undefined); }} />
      <div className={styles.others}>
        <button type="button" disabled={wait > 0} onClick={() => void resend()}>{wait > 0 ? `Send another code in ${wait} s` : 'Send another code'}</button>
        {children}
      </div>
      <div className="pinned">
        {problem && <Failed>{problem}</Failed>}
        <button className={`button ${danger ? 'danger' : 'primary'}`} disabled={busy}>{busy ? 'One moment…' : action}</button>
      </div>
    </form>
  );
}

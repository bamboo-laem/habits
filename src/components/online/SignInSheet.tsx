import { useState } from 'react';
import { deviceName } from '../../app/device';
import { useOnline } from '../../app/useOnline';
import { readPendingCode, savePendingCode } from '../../app/pendingCode';
import { Failed } from '../Failed';
import { Field } from '../Field';
import { Sheet, useCloseSheet } from '../Sheet';
import { useToast } from '../Toast';
import { CodeForm } from './CodeForm';
import { TRIAL_NOTE } from './onlineText';
import { reasonOf } from './reasonOf';
import styles from './Online.module.css';

/** Turns the online backup on, or brings one back. Both are the same: an address, and the code sent to it. */
export const SignInSheet = ({ onClose }: { onClose: () => void }) => <Sheet title="Email backup" onClose={onClose}><SignIn /></Sheet>;

function SignIn() {
  const { online, status } = useOnline();
  const toast = useToast();
  const close = useCloseSheet();
  const [sent, setSent] = useState(readPendingCode);
  const [email, setEmail] = useState(sent?.email ?? (status.is === 'on' ? status.email : ''));

  async function send(to: string) {
    const { challenge } = await online!.sendCode(to);
    const code = { email: to, challenge, askedAt: Date.now() };
    savePendingCode(code);
    setSent(code);
  }

  async function signIn(code: string) {
    const { isNew } = await online!.signIn(sent!.email, sent!, code, deviceName);
    savePendingCode(null);
    toast(isNew ? 'Email backup is on' : 'Signed in. Getting your habits.');
    close();
  }

  function changeEmail() {
    savePendingCode(null);
    setSent(null);
  }

  if (!sent) return <EmailForm email={email} onChange={setEmail} onSend={send} />;
  return (
    <CodeForm email={sent.email} action="Continue" onCode={signIn} onResend={() => send(sent.email)}>
      <button type="button" onClick={changeEmail}>Use another email</button>
    </CodeForm>
  );
}

function EmailForm({ email, onChange, onSend }: { email: string; onChange: (email: string) => void; onSend: (email: string) => Promise<void> }) {
  const [error, setError] = useState<string>();
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (busy) return;
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Type your whole email address.');
    setBusy(true);
    setProblem(undefined);
    try {
      await onSend(email.trim());
    } catch (e) {
      setProblem(reasonOf(e));
      setBusy(false);
    }
  }

  return (
    <form className="pinned-form" noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <p className={styles.text}>Your habits are copied online, and come back when you sign in on another phone. There is no password: a code is emailed to you.</p>
      <Field label="Your email" value={email} error={error} maxLength={254} type="email" inputMode="email" autoComplete="email" autoCapitalize="none"
        onChange={(value) => { onChange(value); setError(undefined); }} />
      <ul className={styles.facts}>
        <li>{TRIAL_NOTE}</li>
        <li>You only get an email when you sign in, or when something about your backup changes.</li>
        <li>Used this before? Type the same email, and your habits come back. What is on this phone is kept too.</li>
        <li>The person who runs this app could read the copy.</li>
      </ul>
      <div className="pinned">
        {problem && <Failed>{problem}</Failed>}
        <button className="button primary" disabled={busy}>{busy ? 'One moment…' : 'Send me a code'}</button>
      </div>
    </form>
  );
}

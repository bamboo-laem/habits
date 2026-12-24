import { useState } from 'react';
import type { SentCode } from '../../application/online/ports';
import { useOnline } from '../../app/useOnline';
import { Failed } from '../Failed';
import { Sheet, useCloseSheet } from '../Sheet';
import { useToast } from '../Toast';
import { CodeForm } from './CodeForm';
import { reasonOf } from './reasonOf';
import styles from './Online.module.css';

export const DeleteOnlineSheet = ({ email, onClose }: { email: string; onClose: () => void }) =>
  <Sheet title="Delete the online backup" onClose={onClose}><DeleteOnline email={email} /></Sheet>;

function DeleteOnline({ email }: { email: string }) {
  const { online } = useOnline();
  const toast = useToast();
  const close = useCloseSheet();
  const [sent, setSent] = useState<SentCode | null>(null);
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function start() {
    setBusy(true);
    setProblem(undefined);
    try {
      setSent(await online!.sendDeleteCode());
    } catch (e) {
      setProblem(reasonOf(e));
      setBusy(false);
    }
  }

  async function finish(code: string) {
    await online!.deleteOnline(sent!, code);
    toast('Online backup deleted');
    close();
  }

  if (sent)
    return <CodeForm email={email} action="Delete the online backup" danger onCode={finish} onResend={async () => setSent(await online!.sendDeleteCode())} />;
  return (
    <div className="pinned-form">
      <p className={styles.text}>This deletes the copy that is online, for every device that uses it. It cannot be undone.</p>
      <p className={styles.text}>The habits on this phone stay. After this, they are only here. To be sure it is you, a code is sent to {email}.</p>
      <div className="pinned">
        {problem && <Failed>{problem}</Failed>}
        <button type="button" className="button primary" disabled={busy} onClick={() => void start()}>{busy ? 'One moment…' : 'Send me a code'}</button>
      </div>
    </div>
  );
}

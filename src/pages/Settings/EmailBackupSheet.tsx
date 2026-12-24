import { CloudUpload, LogIn, Mail } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../app/AppContext';
import { useOnline } from '../../app/useOnline';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { DeleteOnlineSheet } from '../../components/online/DeleteOnlineSheet';
import { onlineText, TRIAL_NOTE } from '../../components/online/onlineText';
import { Sheet } from '../../components/Sheet';
import { useSheets } from '../../components/Sheets';
import styles from './Sheets.module.css';

export const EmailBackupSheet = ({ onClose }: { onClose: () => void }) => <Sheet title="Email backup" onClose={onClose} short><EmailBackup /></Sheet>;

function EmailBackup() {
  const { run } = useApp();
  const { online, status } = useOnline();
  const { openSignIn } = useSheets();
  const [asking, setAsking] = useState<{ what: 'sign-out' | 'others' | 'delete'; email: string } | null>(null);
  if (!online || status.is === 'loading') return null;
  const isOut = status.is === 'on' && status.sync === 'signed-out';

  return (
    <>
      {status.is === 'off' ? (
        <>
          <p className={styles.text}>Keeps a copy of your habits online by itself. If you lose this phone, sign in with your email and they come back. {TRIAL_NOTE}</p>
          <div className={styles.actions}>
            <button type="button" className="button primary" onClick={openSignIn}><Mail size={16} aria-hidden />Set up email backup</button>
          </div>
        </>
      ) : (
        <>
          <p className={styles.email}>{status.email}</p>
          <p className={styles.text} role="status">{onlineText(status)}</p>
          {status.pendingEmail && (
            <p className={styles.warning}>This backup is about to move to {status.pendingEmail}. If that was not you, stop it.
              <button type="button" onClick={() => void run(online.cancelEmailChange(), 'Stopped')}>Stop it</button></p>
          )}
          <div className={styles.actions}>
            {isOut
              ? <button type="button" className="button primary" onClick={openSignIn}><LogIn size={16} aria-hidden />Sign in again</button>
              : <button type="button" className="button" disabled={status.sync === 'saving'} onClick={() => void online.run()}><CloudUpload size={16} aria-hidden />Back up now</button>}
          </div>
          <div className={styles.links}>
            <button type="button" onClick={() => setAsking({ what: 'sign-out', email: status.email })}>{isOut ? 'Turn off on this phone' : 'Sign out'}</button>
            {!isOut && <button type="button" onClick={() => setAsking({ what: 'others', email: status.email })}>Sign out other devices</button>}
            {!isOut && <button type="button" onClick={() => setAsking({ what: 'delete', email: status.email })}>Delete the online backup</button>}
          </div>
        </>
      )}
      {asking?.what === 'sign-out' && (
        <ConfirmSheet title="Sign out?" action="Sign out" onClose={() => setAsking(null)} onConfirm={() => run(online.signOut(), 'Signed out')}>
          Your habits stay on this phone, and the online copy stays online. New changes are not backed up until you sign in again.
        </ConfirmSheet>
      )}
      {asking?.what === 'others' && (
        <ConfirmSheet title="Sign out other devices?" action="Sign them out" onClose={() => setAsking(null)}
          onConfirm={() => run(online.signOutOthers(), 'Other devices are signed out')}>
          Every other phone or computer that uses this backup is signed out. Do this if you lost one, or if you got an email about a sign-in that was not you.
        </ConfirmSheet>
      )}
      {asking?.what === 'delete' && <DeleteOnlineSheet email={asking.email} onClose={() => setAsking(null)} />}
    </>
  );
}

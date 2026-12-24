import { Link } from 'react-router';
import { shouldInstallFirst } from '../../app/device';
import { useOnline } from '../../app/useOnline';
import { usePlaces } from '../../app/usePlaces';
import { useSettings } from '../../app/useSettings';
import { useToday } from '../../app/useToday';
import { isBackupDue } from '../../application/backupDue';
import { useSaveBackup } from '../../components/backup/useSaveBackup';
import { useSheets } from '../../components/Sheets';
import type { Logs } from '../../domain/habit';
import styles from './Notice.module.css';

/** At most one quiet line about keeping the habits safe. */
export function Notice({ logs }: { logs: Logs }) {
  const { lastBackup } = useSettings();
  const today = useToday();
  const saveBackup = useSaveBackup();
  const { toSettings } = usePlaces();
  const { status } = useOnline();
  const { openSignIn } = useSheets();
  // A file made by hand counts as much as an online backup that got through.
  const last = [lastBackup, status.is === 'on' ? status.doneAt : null].filter((time) => time !== null).sort().at(-1) ?? null;

  if (shouldInstallFirst)
    return <p className={styles.notice}>These habits are only in this browser.
      <Link to="/settings" onClick={(e) => { e.preventDefault(); toSettings('backup'); }}>Move them</Link></p>;
  if (status.is === 'on' && status.sync === 'signed-out')
    return <p className={styles.notice}>Email backup has stopped.<button type="button" onClick={openSignIn}>Sign in again</button></p>;
  if (isBackupDue(last, logs, today))
    return <p className={styles.notice}>Time for a backup.<button type="button" onClick={() => void saveBackup()}>Back up</button></p>;
  return null;
}

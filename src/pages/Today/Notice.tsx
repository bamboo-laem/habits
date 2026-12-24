import { Link } from 'react-router';
import { shouldInstallFirst } from '../../app/device';
import { usePlaces } from '../../app/usePlaces';
import { useSettings } from '../../app/useSettings';
import { useToday } from '../../app/useToday';
import { isBackupDue } from '../../application/backupDue';
import { useSaveBackup } from '../../components/backup/useSaveBackup';
import type { Logs } from '../../domain/habit';
import styles from './Notice.module.css';

/** At most one quiet line about keeping the habits safe. */
export function Notice({ logs }: { logs: Logs }) {
  const { lastBackup } = useSettings();
  const today = useToday();
  const saveBackup = useSaveBackup();
  const { toSettings } = usePlaces();

  if (shouldInstallFirst)
    return <p className={styles.notice}>These habits are only in this browser.
      <Link to="/settings" onClick={(e) => { e.preventDefault(); toSettings(); }}>Move them</Link></p>;
  if (isBackupDue(lastBackup, logs, today))
    return <p className={styles.notice}>Time for a backup.<button type="button" onClick={() => void saveBackup()}>Back up</button></p>;
  return null;
}

import { Download } from 'lucide-react';
import { shouldInstallFirst } from '../../app/device';
import { useOnline } from '../../app/useOnline';
import { useSettings } from '../../app/useSettings';
import { RestoreFile } from '../../components/backup/RestoreFile';
import { useSaveBackup } from '../../components/backup/useSaveBackup';
import { Sheet } from '../../components/Sheet';
import styles from './Sheets.module.css';

export function BackupSheet({ onClose }: { onClose: () => void }) {
  const { lastBackup } = useSettings();
  const saveBackup = useSaveBackup();
  const isOnline = useOnline().status.is === 'on';
  const last = lastBackup && new Date(lastBackup).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <Sheet title="Backup file" onClose={onClose} short>
      <p className={styles.text}>
        {last ? `Last one made on ${last}.` : 'None made yet.'} {isOnline
          ? 'A file that you keep yourself, in case you ever want one.'
          : 'Your habits are only on this phone, so keep a file somewhere else, such as iCloud Drive.'}
        {shouldInstallFirst && ' The Home Screen app keeps its own habits. To move these there, make a backup here and restore it in the app.'}
      </p>
      <div className={styles.actions}>
        <button type="button" className={`button ${isOnline ? '' : 'primary'}`} onClick={() => void saveBackup()}><Download size={16} aria-hidden />Make a backup</button>
        <RestoreFile />
      </div>
    </Sheet>
  );
}

import type { KnownHabits } from '../../application/dataState';
import type { CopyInfo } from '../../application/ports';
import { formatDate } from '../../domain/localDate';
import { useOnline } from '../../app/useOnline';
import { onlineText } from '../online/onlineText';
import { useSheets } from '../Sheets';
import { RestoreFile } from '../backup/RestoreFile';
import { SafetyCopyList } from '../backup/SafetyCopyList';
import { plural } from '../habitText';
import styles from './Start.module.css';

interface Props {
  known: KnownHabits | null;
  copies: CopyInfo[];
  startFresh: () => void;
}

/** For when there were habits and now there are none, which the user did not do. */
export function MissingData({ known, copies, startFresh }: Props) {
  const { openSignIn } = useSheets();
  const { online, status } = useOnline();
  const needsCode = status.is === 'off' || (status.is === 'on' && status.sync === 'signed-out');
  const before = known && `On ${formatDate(known.date, { day: 'numeric', month: 'long' })} there ${known.count === 1 ? 'was' : 'were'} ${plural(known.count, 'habit')} here. `;
  return (
    <main className={`page ${styles.alone}`}>
      <h1>Your habits are missing</h1>
      <p className={styles.text}>
        {before}The phone no longer has them. {copies.length > 0 ? 'The app kept copies, so you can bring them back.' : 'If you have a backup file, you can bring them back.'}
      </p>
      {copies.length > 0 && <section className={styles.copies}><h2>Copies on this phone</h2><SafetyCopyList copies={copies} /></section>}
      <div className={styles.actions}>
        {status.is === 'on' && <p className={styles.text} role="status">{onlineText(status)}</p>}
        {online && needsCode && <button type="button" className="button" onClick={openSignIn}>Get them from my email backup</button>}
        <RestoreFile />
        <button type="button" className={styles.quiet} onClick={startFresh}>Start again without them</button>
      </div>
    </main>
  );
}

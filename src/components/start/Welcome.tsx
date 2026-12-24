import { useOnline } from '../../app/useOnline';
import { onlineText } from '../online/onlineText';
import { useSheets } from '../Sheets';
import styles from './Start.module.css';
import { StartPage } from './StartPage';

export function Welcome() {
  const { openAdd, openSignIn } = useSheets();
  const { online, status } = useOnline();
  return (
    <StartPage title="Habits" text="Each habit is a line of light. Finish them all and you get the whole spectrum.">
      <div className={styles.actions}>
        <button type="button" className="button primary" onClick={openAdd}>Add your first habit</button>
        {online && status.is === 'off' && <button type="button" className={styles.quiet} onClick={openSignIn}>I have an email backup</button>}
        {status.is === 'on' && <p className={styles.text} role="status">{onlineText(status)}</p>}
      </div>
    </StartPage>
  );
}

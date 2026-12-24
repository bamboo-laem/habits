import { useSheets } from '../Sheets';
import styles from './Start.module.css';
import { StartPage } from './StartPage';

export function Welcome() {
  const { openAdd } = useSheets();
  return (
    <StartPage title="Habits" text="Each habit is a line of light. Finish them all and you get the whole spectrum.">
      <div className={styles.actions}>
        <button type="button" className="button primary" onClick={openAdd}>Add your first habit</button>
      </div>
    </StartPage>
  );
}

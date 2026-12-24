import { CircleCheckBig, Share, SquarePlus } from 'lucide-react';
import styles from './Start.module.css';
import { StartPage } from './StartPage';

/** For a browser tab on an iPhone, where habits would be kept apart from those of the Home Screen app. */
export function InstallStep({ onSkip }: { onSkip: () => void }) {
  return (
    <StartPage alone title="Put Habits on your Home Screen" text="Do this first. It then opens as its own app, works offline, and keeps your habits there.">
      <ol className={styles.steps}>
        <li><Share size={18} aria-hidden /><span>Tap Share, by the address. In Safari it may be under the three dots.</span></li>
        <li><SquarePlus size={18} aria-hidden /><span>Choose Add to Home Screen. You may need to tap More first. If you see Open as Web App, leave it on.</span></li>
        <li><CircleCheckBig size={18} aria-hidden /><span>Open Habits from your Home Screen and add your first habit.</span></li>
      </ol>
      <button type="button" className={styles.quiet} onClick={onSkip}>Use it in this browser instead</button>
    </StartPage>
  );
}

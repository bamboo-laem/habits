import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../app/AppContext';
import { offerFile } from '../../app/device';
import type { CopyInfo, CopyReason } from '../../application/ports';
import { localDateOf } from '../../domain/localDate';
import { ConfirmSheet } from '../ConfirmSheet';
import { plural } from '../habitText';
import { useToast } from '../Toast';
import styles from './SafetyCopyList.module.css';

const REASONS: Record<CopyReason, string> = {
  daily: 'The daily copy.',
  delete: 'Made before a habit was deleted.',
  restore: 'Made before a backup was restored.',
  upgrade: 'Made before the app was updated.',
};

const timeOf = (copy: CopyInfo) =>
  new Date(copy.madeAt).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** The copies the app keeps by itself. A tap on one offers to bring it back or to save it elsewhere. */
export function SafetyCopyList({ copies, onRestored }: { copies: CopyInfo[]; onRestored?: () => void }) {
  const { safety, run } = useApp();
  const toast = useToast();
  const [chosen, setChosen] = useState<CopyInfo | null>(null);

  async function restore(copy: CopyInfo) {
    const restored = await run(safety.restoreCopy(copy.id), 'Copy restored');
    if (restored) onRestored?.();
    return restored;
  }

  async function save(copy: CopyInfo) {
    try {
      await offerFile(`habits-${localDateOf(new Date(copy.madeAt))}.json`, await safety.copyText(copy.id));
    } catch (error) {
      console.error(error);
      toast('The copy could not be saved as a file.');
    }
  }

  return (
    <>
      <ul className={styles.list}>
        {copies.map((copy) => (
          <li key={copy.id}>
            <button type="button" className={styles.copy} onClick={() => setChosen(copy)}>
              <span className={styles.when}>{timeOf(copy)}</span>
              <span className="muted">{plural(copy.habits, 'habit')}</span>
              <ChevronRight size={14} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      {chosen && (
        <ConfirmSheet title={`Copy from ${timeOf(chosen)}`} action="Restore this copy" onClose={() => setChosen(null)} onConfirm={() => restore(chosen)}
          more={<button type="button" className="button" onClick={() => void save(chosen)}>Save as a file</button>}>
          {REASONS[chosen.reason]} It has {plural(chosen.habits, 'habit')} and {plural(chosen.entries, 'logged day')}.
          Restoring it replaces what is in the app now, which is copied first.
        </ConfirmSheet>
      )}
    </>
  );
}

import { Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { useApp, useHabits } from '../../app/AppContext';
import type { Snapshot } from '../../application/ports';
import { ConfirmSheet } from '../ConfirmSheet';
import { Failed } from '../Failed';
import { plural } from '../habitText';

/** Picks a backup file, checks it, and asks before it replaces anything. */
export function RestoreFile() {
  const { safety, run } = useApp();
  const hasHabits = useHabits()?.length !== 0;
  const [found, setFound] = useState<Snapshot | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  async function open(file: File | undefined) {
    if (!file) return;
    setProblem(null);
    try {
      // Loaded when needed, because its checks bring in a large library.
      const { readBackup } = await import('../../application/backup');
      setFound(readBackup(await file.text()));
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'That file could not be read.');
    }
  }

  return (
    <>
      <button type="button" className="button" onClick={() => picker.current!.click()}><Upload size={16} aria-hidden />Restore from a file</button>
      <input ref={picker} type="file" accept=".json,application/json" hidden aria-label="Backup file"
        onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ''; }} />
      {problem && <Failed>{problem}</Failed>}
      {found && (
        <ConfirmSheet title="Restore this backup?" action="Restore" onClose={() => setFound(null)}
          onConfirm={() => run(safety.restore(found), 'Backup restored')}>
          It has {plural(found.habits.length, 'habit')} and {plural(found.entries.length, 'logged day')}.
          {hasHabits && ' It replaces everything in the app now. A safety copy of that is made first.'}
        </ConfirmSheet>
      )}
    </>
  );
}

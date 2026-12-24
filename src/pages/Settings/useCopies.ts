import { useCallback, useEffect, useState } from 'react';
import { useApp, useHabits } from '../../app/AppContext';
import type { CopyInfo } from '../../application/ports';

/** The safety copies, newest first. `load` looks again. */
export function useCopies() {
  const { safety } = useApp();
  // A restore or a deletion makes another copy.
  const habits = useHabits();
  const [copies, setCopies] = useState<CopyInfo[]>([]);
  const load = useCallback(() => void safety.listCopies().then(setCopies, console.error), [safety]);
  useEffect(load, [load, habits]);
  return { copies, load };
}

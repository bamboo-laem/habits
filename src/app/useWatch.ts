import { useEffect, useState } from 'react';
import type { Watch } from '../application/ports';

/**
 * Keeps a component up to date with a watch. Undefined while loading, or when there is nothing to watch.
 * The watch must be stable between renders. A failure is thrown, for the error screen to catch.
 */
export function useWatch<T>(watch: Watch<T> | null): T | undefined {
  const [state, setState] = useState<{ of: Watch<T> } & ({ data: T } | { error: unknown })>();
  useEffect(() => watch?.((data) => setState({ of: watch, data }), (error) => setState({ of: watch, error })), [watch]);
  // What an earlier watch found would be wrong for this one.
  if (!watch || state?.of !== watch) return undefined;
  if ('error' in state) throw state.error;
  return state.data;
}

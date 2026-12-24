import { useMemo } from 'react';
import { useNavigate } from 'react-router';

/** The router keeps the state of a screen here. Read when needed, so that hidden screens need not redraw on every switch. */
const settingsFrom = () => (history.state as { usr?: { from?: string } | null } | null)?.usr?.from ?? '/';

/**
 * Moves between the screens. Each takes the place of the one before it, so the history holds a single page.
 * With more, an iPhone lets a swipe drag one screen over the other, and an app cannot change how that looks.
 */
export function usePlaces() {
  const navigate = useNavigate();
  return useMemo(() => {
    const go = (to: string, state: unknown = null) => void navigate(to, { replace: true, state });
    return {
      toToday: (state?: unknown) => go('/', state),
      toProgress: () => go('/progress'),
      toSettings: () => go('/settings', { from: location.hash.startsWith('#/progress') ? '/progress' : '/' }),
      leaveSettings: () => go(settingsFrom()),
      settingsCameFrom: () => (settingsFrom() === '/progress' ? 'Progress' : 'Today'),
    };
  }, [navigate]);
}

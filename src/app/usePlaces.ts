import { useMemo } from 'react';
import { useNavigate } from 'react-router';

/** What a row in Settings opens. */
export type SettingsSheet = 'colors' | 'text' | 'categories' | 'skip' | 'archived' | 'week' | 'email' | 'backup' | 'copies';

interface SettingsState {
  from: string;
  /** Open from the start. */
  sheet: SettingsSheet | null;
}

/** The router keeps the state of a screen here. Read when needed, so that hidden screens need not redraw on every switch. */
const settingsState = () => (history.state as { usr?: Partial<SettingsState> | null } | null)?.usr;
const settingsFrom = () => settingsState()?.from ?? '/';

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
      toSettings: (sheet: SettingsSheet | null = null) =>
        go('/settings', { from: location.hash.startsWith('#/progress') ? '/progress' : '/', sheet } satisfies SettingsState),
      leaveSettings: () => go(settingsFrom()),
      settingsSheet: () => settingsState()?.sheet ?? null,
      settingsCameFrom: () => (settingsFrom() === '/progress' ? 'Progress' : 'Today'),
    };
  }, [navigate]);
}

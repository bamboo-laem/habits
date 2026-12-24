import { useMemo } from 'react';
import { useNavigate } from 'react-router';

/** The router keeps its position in the history here. */
const isOnTheRight = () => ((history.state as { idx?: number } | null)?.idx ?? 0) > 0;

/**
 * Moves between the screens. An iPhone swipes through the pages that were visited, in that order, so the history
 * is kept as short as the app looks: Today on the left, Progress on the right, and nothing beyond them.
 * Settings takes the place of the screen it was opened from.
 */
export function usePlaces() {
  const navigate = useNavigate();
  return useMemo(() => ({
    toToday: (state: unknown = null) => {
      const show = () => void navigate('/', { replace: true, state });
      if (!isOnTheRight()) return show();
      addEventListener('popstate', show, { once: true });
      void navigate(-1);
    },
    toProgress: () => void navigate('/progress', { replace: isOnTheRight() }),
    toSettings: () => void navigate('/settings', { replace: true }),
    leaveSettings: () => void navigate(isOnTheRight() ? '/progress' : '/', { replace: true }),
    settingsCameFrom: () => (isOnTheRight() ? 'Progress' : 'Today'),
  }), [navigate]);
}

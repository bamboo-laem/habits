import { useSyncExternalStore } from 'react';
import { localDateOf } from '../domain/localDate';

function subscribe(onChange: () => void) {
  // iOS keeps the app suspended overnight, so check on return as well as on a timer.
  const timer = setInterval(onChange, 30_000);
  document.addEventListener('visibilitychange', onChange);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onChange);
  };
}

/** Today's date. Re-renders when the day changes. */
export const useToday = () => useSyncExternalStore(subscribe, () => localDateOf(new Date()));

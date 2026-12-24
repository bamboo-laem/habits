import { useEffect } from 'react';
import type { OnlineBackup } from '../application/online/onlineBackup';

/** Keeps the online backup going while the app is open. */
export function useOnlineRuns(online: OnlineBackup | null) {
  useEffect(() => {
    if (!online) return;
    const stop = online.start();
    // Put away: whatever waits is sent at once. Opened again: another device may have news.
    const look = () => online.wake(document.visibilityState === 'visible');
    const back = () => online.wake();
    document.addEventListener('visibilitychange', look);
    window.addEventListener('online', back);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', look);
      window.removeEventListener('online', back);
    };
  }, [online]);
}

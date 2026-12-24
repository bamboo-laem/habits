import { useContext, useSyncExternalStore } from 'react';
import type { OnlineStatus } from '../application/online/onlineBackup';
import { AppContext } from './AppContext';

const OFF: OnlineStatus = { is: 'off' };
const never = () => () => {};

/** The online backup and how it is doing. `online` is null in a build without a server, and then nothing about it is shown. */
export function useOnline() {
  const online = useContext(AppContext)?.online ?? null;
  const status = useSyncExternalStore(online?.subscribe ?? never, online?.getStatus ?? (() => OFF));
  return { online, status };
}

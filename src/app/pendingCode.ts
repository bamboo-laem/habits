import { settingsStore, type PendingCode } from '../data/settingsStore';

/** As long as the server takes the code. */
const LIFETIME_MS = 10 * 60_000;

/** An iPhone may reload the app while the user looks for the code in Mail. */
export function readPendingCode(): PendingCode | null {
  const { pendingCode } = settingsStore.get();
  return pendingCode && Date.now() - pendingCode.askedAt < LIFETIME_MS ? pendingCode : null;
}

export const savePendingCode = (pendingCode: PendingCode | null) => settingsStore.set({ pendingCode });

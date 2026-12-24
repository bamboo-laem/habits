import type Dexie from 'dexie';

/** iOS can close the database while the app is in the background. The next use then fails, though nothing is wrong with the data. */
function isLostConnection(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return ['DatabaseClosedError', 'InvalidStateError'].includes(error.name)
    || /connection to indexed database server lost|connection is closing/i.test(error.message)
    || isLostConnection((error as { inner?: unknown }).inner);
}

/**
 * Reopens the database and tries once more if the connection was lost. The first try may have been saved
 * before its answer was lost, so the work must be safe to do twice.
 */
export async function retryIfLost<T>(db: Dexie, work: () => Promise<T>): Promise<T> {
  const connection = db.backendDB();
  try {
    return await work();
  } catch (error) {
    if (!isLostConnection(error)) throw error;
    // Another call may have reopened it already.
    if (db.backendDB() === connection) db.close({ disableAutoOpen: false });
    await db.open();
    return work();
  }
}

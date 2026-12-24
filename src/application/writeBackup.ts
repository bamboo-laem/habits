import type { Category } from '../domain/category';
import { isSkipped, type Entry } from '../domain/habit';

// Apart from readBackup, whose checks bring in a large library that is not needed to start the app.

/** Rises together with the version of the database, so old rows can be written out as they are. */
export const BACKUP_VERSION = 3;

export interface Saved {
  habits: { id: string }[];
  entries: Entry[];
  /** Since version 3. */
  categories?: Category[];
}

const isShown = ({ habits }: Saved) => {
  const ids = new Set(habits.map((habit) => habit.id));
  return (entry: Entry) => ids.has(entry.habitId) && (entry.value > 0 || isSkipped(entry));
};

/** Leaves out entries that no screen can show, because readBackup would refuse the whole file for them. */
export function writeBackup(saved: Saved, now: Date, version = BACKUP_VERSION): string {
  const { entries, ...others } = saved;
  // The entries come last, where writeBackupGently fills them in.
  return JSON.stringify({ app: 'habit-tracker', version, exportedAt: now.toISOString(), ...others, entries: entries.filter(isShown(saved)) });
}

const PIECE = 2000;
const freeTheScreen = () => new Promise((resolve) => setTimeout(resolve));

/** Writes the same text as writeBackup, with pauses, because years of history take long enough to notice. */
export async function writeBackupGently(saved: Saved, now: Date): Promise<string> {
  const entries = saved.entries.filter(isShown(saved));
  const pieces: string[] = [];
  for (let i = 0; i < entries.length; i += PIECE) {
    pieces.push(JSON.stringify(entries.slice(i, i + PIECE)).slice(1, -1));
    await freeTheScreen();
  }
  const withoutEntries = writeBackup({ ...saved, entries: [] }, now);
  return `${withoutEntries.slice(0, -']}'.length)}${pieces.join(',')}]}`;
}

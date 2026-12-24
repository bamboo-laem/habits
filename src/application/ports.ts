import type { Entry, Habit } from '../domain/habit';
import type { LocalDate } from '../domain/localDate';

export interface Snapshot {
  habits: Habit[];
  entries: Entry[];
}

/** Watches call onData now and after each change to what they cover. Call the function they return to stop. */
export type Watch<T> = (onData: (data: T) => void, onError: (error: unknown) => void) => () => void;

/**
 * Where habits are kept. Today that is the phone; a synced version would implement this too.
 * Watches are narrow on purpose: logging one habit must not reload the others.
 */
export interface HabitRepository {
  watchHabits: Watch<Habit[]>;
  /** One habit's entries, from the given day on, or all of them. */
  watchLog(habitId: string, from: LocalDate | null): Watch<Entry[]>;
  /** Every habit's entries from one day to another, both included. Changes outside those days are not reported. */
  watchBetween(from: LocalDate, to: LocalDate): Watch<Entry[]>;

  /** Loads the whole history. Only for backups and safety copies. */
  readAll(): Promise<Snapshot>;
  /** The same, one habit at a time so the screen stays free. A change made meanwhile may or may not be in it. */
  readAllGently(): Promise<Snapshot>;

  /** Reads and writes in one transaction, so habits made at the same moment do not get the same place. */
  addHabits(make: (existing: Habit[]) => Habit[]): Promise<Habit[]>;
  saveHabits(habits: Habit[]): Promise<void>;
  /** Also deletes the habit's entries. Resolves to what was removed. */
  deleteHabit(id: string): Promise<Snapshot>;
  /** Puts back what deleteHabit removed. */
  putBack(removed: Snapshot): Promise<void>;
  /** Reads and writes in one transaction, so two quick taps both count. Returning null clears the day. */
  updateEntry(habitId: string, date: LocalDate, change: (current: Entry | undefined) => Entry | null): Promise<void>;
  /** Replaces everything or, if any of it fails, nothing. */
  replaceAll(snapshot: Snapshot): Promise<void>;
}

export type CopyReason = 'daily' | 'delete' | 'restore' | 'upgrade';

export interface CopyInfo {
  id: number;
  /** ISO time. */
  madeAt: string;
  /** What was about to happen. */
  reason: CopyReason;
  habits: number;
  entries: number;
}

/** A backup file kept on the device. Being text, it can still be read when the saved fields change. */
export type SafetyCopy = Omit<CopyInfo, 'id'> & { text: string };

/** Where safety copies are kept, apart from the habits so that one fault cannot take both. */
export interface SafetyCopies {
  /** Newest first. */
  list(): Promise<CopyInfo[]>;
  readText(id: number): Promise<string>;
  /** Also drops the copies that copiesToDrop names, in the same transaction. */
  save(copy: SafetyCopy): Promise<void>;
}

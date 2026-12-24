import type { Category } from '../domain/category';
import type { Entry, Habit } from '../domain/habit';
import type { LocalDate } from '../domain/localDate';

/** Habits with their whole history. */
export interface HabitsWithEntries {
  habits: Habit[];
  entries: Entry[];
}

/** Everything the user has made. */
export interface Snapshot extends HabitsWithEntries {
  categories: Category[];
}

/** Watches call onData now and after each change to what they cover. Call the function they return to stop. */
export type Watch<T> = (onData: (data: T) => void, onError: (error: unknown) => void) => () => void;

/** What a save touched. */
export interface Change {
  /** Habits and categories that the user removed. */
  removed?: string[];
  /** Days that the user cleared, of habits that are still there. */
  cleared?: Pick<Entry, 'habitId' | 'date'>[];
  /** The only day it touched. Left out, it may have been anything. */
  day?: { habitId: string; date: LocalDate };
}

/** What to do to a habit and its days. */
export interface HabitUpdate {
  /** Null deletes it with all its days. Left out, it stays as it is. */
  habit?: Habit | null;
  put?: Entry[];
  clear?: LocalDate[];
}

/**
 * Where habits are kept. That is always the phone, also with an online backup.
 * Watches are narrow on purpose: logging one habit must not reload the others.
 */
export interface HabitRepository {
  watchHabits: Watch<Habit[]>;
  watchCategories: Watch<Category[]>;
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
  /** Reads and writes in one transaction. Refuses if the habit no longer exists, so that nothing brings it back without its days. */
  changeHabit(id: string, change: (current: Habit) => Habit): Promise<void>;
  /** Also deletes the habit's entries. Resolves to what was removed. */
  deleteHabit(id: string): Promise<HabitsWithEntries>;
  /** Puts back what deleteHabit removed. */
  putBack(removed: HabitsWithEntries): Promise<void>;
  /**
   * Reads and writes in one transaction, so two quick taps both count. Returning null clears the day.
   * Resolves to what was there before.
   */
  updateEntry(habitId: string, date: LocalDate, change: (current: Entry | null) => Entry | null): Promise<Entry | null>;
  /** Reads and writes in one transaction, so two categories cannot get the same name. */
  updateCategories(change: (current: Category[]) => Category[]): Promise<void>;
  /** Changes many days or, if any of it fails, none. Days of habits that no longer exist are left out. It is given every entry between the two days, both included. */
  updateBetween(from: LocalDate, to: LocalDate, change: (entries: Entry[]) => { put?: Entry[]; clear?: Pick<Entry, 'habitId' | 'date'>[] }): Promise<void>;
  /** Replaces everything or, if any of it fails, nothing. */
  replaceAll(snapshot: Snapshot): Promise<void>;

  /** Calls back after each change that the user made. Call the function it returns to stop. */
  onChange(listener: (change: Change) => void): () => void;
  /** All entries of one habit. */
  readLog(habitId: string): Promise<Entry[]>;
  /**
   * For what comes from the online backup, and not reported by onChange. Reads and writes in one transaction, so a tap
   * at that moment is not lost. It is given the entries of the months named, such as "2026-12", or of all of them.
   */
  updateHabit(id: string, months: string[] | 'all', change: (habit: Habit | null, entries: Entry[]) => HabitUpdate): Promise<void>;
  /** The same for categories. */
  receiveCategories(change: (current: Category[]) => Category[]): Promise<void>;
  /** Gives a habit or category another id, with everything that belongs to it, or changes nothing. */
  changeId(from: string, to: string): Promise<void>;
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

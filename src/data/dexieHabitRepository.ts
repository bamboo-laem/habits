import Dexie, { liveQuery, type Table } from 'dexie';
import type { HabitRepository, SafetyCopies, Snapshot, Watch } from '../application/ports';
import { makeCopy } from '../application/safetyCopy';
import { habitsFromVersion1, type HabitV1 } from '../application/version1';
import { isSameEntry, type Entry, type Habit } from '../domain/habit';
import type { LocalDate } from '../domain/localDate';
import { retryIfLost } from './lostConnection';

class HabitDatabase extends Dexie {
  habits!: Table<Habit, string>;
  entries!: Table<Entry, [string, LocalDate]>;

  constructor(name: string) {
    super(name);
    // Never edit a released version. Add the next one with an upgrade() so existing phones migrate,
    // and raise BACKUP_VERSION with it.
    this.version(1).stores({ habits: 'id', entries: '[habitId+date], date' });
    this.version(2).upgrade(async (transaction) => {
      const habits = transaction.table<HabitV1 | Habit>('habits');
      await habits.bulkPut(habitsFromVersion1((await habits.toArray()) as HabitV1[]));
    });
  }
}

/** The rows as an older version of the app saved them, or null if there is nothing to upgrade. */
async function readBeforeUpgrade({ name, verno }: Dexie) {
  const existing = (await indexedDB.databases()).find((database) => database.name === name);
  // Dexie stores version 1 as 10.
  if (!existing || existing.version! >= verno * 10) return null;
  const old = new Dexie(name);
  try {
    await old.open();
    const [habits, entries] = await Promise.all([old.table<{ id: string }>('habits').toArray(), old.table<Entry>('entries').toArray()]);
    return { version: Math.floor(old.verno), habits, entries };
  } finally {
    old.close();
  }
}

export class DexieHabitRepository implements HabitRepository {
  private readonly db: HabitDatabase;
  private opening: Promise<unknown> | undefined;

  constructor(private readonly copies: SafetyCopies, name = 'habit-tracker') {
    this.db = new HabitDatabase(name);
  }

  watchHabits: Watch<Habit[]> = this.watch(() => this.habitsInOrder());

  watchLog(habitId: string, from: LocalDate | null) {
    return this.watch(() => this.logRange(habitId, from).toArray());
  }

  watchBetween(from: LocalDate, to: LocalDate) {
    return this.watch(() => this.db.entries.where('date').between(from, to, true, true).toArray());
  }

  readAll(): Promise<Snapshot> {
    return this.use(() => this.db.transaction('r', this.db.habits, this.db.entries, async () => {
      const [habits, entries] = await Promise.all([this.habitsInOrder(), this.db.entries.toArray()]);
      return { habits, entries };
    }));
  }

  async readAllGently(): Promise<Snapshot> {
    const habits = await this.use(() => this.habitsInOrder());
    const entries: Entry[] = [];
    for (const { id } of habits) for (const entry of await this.use(() => this.logRange(id, null).toArray())) entries.push(entry);
    return { habits, entries };
  }

  addHabits(make: (existing: Habit[]) => Habit[]) {
    // Made once, so that a second try saves the same habits again and not twice as many.
    let added: Habit[] | undefined;
    return this.use(() => this.db.transaction('rw', this.db.habits, async () => {
      added ??= make(await this.habitsInOrder());
      await this.db.habits.bulkPut(added);
      return added;
    }));
  }

  async saveHabits(habits: Habit[]) {
    await this.use(() => this.db.habits.bulkPut(habits));
  }

  deleteHabit(id: string) {
    // Kept from the first try, because a second one may find the habit already gone.
    let removed: Snapshot | undefined;
    return this.use(() => this.db.transaction('rw', this.db.habits, this.db.entries, async () => {
      removed ??= {
        habits: await this.db.habits.where('id').equals(id).toArray(),
        entries: await this.logRange(id, null).toArray(),
      };
      await this.db.habits.delete(id);
      await this.logRange(id, null).delete();
      return removed;
    }));
  }

  putBack({ habits, entries }: Snapshot) {
    return this.use(() => this.db.transaction('rw', this.db.habits, this.db.entries, async () => {
      await this.db.habits.bulkPut(habits);
      await this.db.entries.bulkPut(entries);
    }));
  }

  updateEntry(habitId: string, date: LocalDate, change: (current: Entry | undefined) => Entry | null) {
    let written: Entry | null | undefined;
    return this.use(() => this.db.transaction('rw', this.db.habits, this.db.entries, async () => {
      if (!(await this.db.habits.get(habitId))) throw new Error('This habit no longer exists.');
      const current = await this.db.entries.get([habitId, date]);
      // On a second try, the first one may turn out to have been saved. Adding again would count twice.
      if (written !== undefined && isSameEntry(current, written)) return;
      written = change(current);
      if (written) await this.db.entries.put(written);
      else await this.db.entries.delete([habitId, date]);
    }));
  }

  replaceAll({ habits, entries }: Snapshot) {
    return this.use(() => this.db.transaction('rw', this.db.habits, this.db.entries, async () => {
      await Promise.all([this.db.habits.clear(), this.db.entries.clear()]);
      await this.db.habits.bulkAdd(habits);
      await this.db.entries.bulkAdd(entries);
      // Throwing here, inside the transaction, brings the old data back.
      if ((await this.db.habits.count()) !== habits.length || (await this.db.entries.count()) !== entries.length)
        throw new Error('The phone did not keep everything, so nothing was replaced.');
    }));
  }

  /** Dexie re-runs the query only when a write lands in the key range it read. */
  private watch<T>(query: () => Promise<T>): Watch<T> {
    return (onData, onError) => {
      let subscription: { unsubscribe: () => void } | undefined;
      let stopped = false;
      // Opened first, because liveQuery keeps quiet about a database that will not open.
      this.open().then(() => {
        if (!stopped) subscription = liveQuery(() => retryIfLost(this.db, query)).subscribe({ next: onData, error: onError });
      }).catch(onError);
      return () => {
        stopped = true;
        subscription?.unsubscribe();
      };
    };
  }

  private async use<T>(work: () => Promise<T>): Promise<T> {
    await this.open();
    return retryIfLost(this.db, work);
  }

  private open() {
    return (this.opening ??= this.copyThenUpgrade());
  }

  /** If the copy cannot be made, this fails and the old data stays as it was. */
  private async copyThenUpgrade() {
    const old = await readBeforeUpgrade(this.db);
    const copy = old && makeCopy(old, 'upgrade', new Date(), old.version);
    if (copy) await this.copies.save(copy);
    await this.db.open();
  }

  private async habitsInOrder() {
    return (await this.db.habits.toArray()).sort((a, b) => a.order - b.order);
  }

  private logRange(habitId: string, from: LocalDate | null) {
    return this.db.entries
      .where('[habitId+date]')
      .between([habitId, from ?? Dexie.minKey], [habitId, Dexie.maxKey], true, true);
  }
}

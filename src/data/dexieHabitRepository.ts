import Dexie, { liveQuery, type Table } from 'dexie';
import type { HabitRepository, HabitsWithEntries, SafetyCopies, Snapshot, Watch } from '../application/ports';
import { makeCopy } from '../application/safetyCopy';
import { habitsFromVersion1, type HabitV1 } from '../application/version1';
import { habitsFromVersion2, type HabitV2 } from '../application/version2';
import type { Saved } from '../application/writeBackup';
import type { Category } from '../domain/category';
import { isSameEntry, type Entry, type Habit } from '../domain/habit';
import type { LocalDate } from '../domain/localDate';
import { retryIfLost } from './lostConnection';

class HabitDatabase extends Dexie {
  habits!: Table<Habit, string>;
  entries!: Table<Entry, [string, LocalDate]>;
  categories!: Table<Category, string>;

  constructor(name: string) {
    super(name);
    // Never edit a released version. Add the next one with an upgrade() so existing phones migrate,
    // and raise BACKUP_VERSION with it.
    this.version(1).stores({ habits: 'id', entries: '[habitId+date], date' });
    this.version(2).upgrade(async (transaction) => {
      const habits = transaction.table<HabitV1 | HabitV2>('habits');
      await habits.bulkPut(habitsFromVersion1((await habits.toArray()) as HabitV1[]));
    });
    this.version(3).stores({ categories: 'id' }).upgrade(async (transaction) => {
      const habits = transaction.table<HabitV2>('habits');
      await habits.bulkPut(habitsFromVersion2(await habits.toArray()));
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
    const rows = await Promise.all(old.tables.map(async (table) => [table.name, await table.toArray()] as const));
    return { version: Math.floor(old.verno), saved: Object.fromEntries(rows) as unknown as Saved };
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

  watchCategories: Watch<Category[]> = this.watch(() => this.categoriesInOrder());

  watchLog(habitId: string, from: LocalDate | null) {
    return this.watch(() => this.logRange(habitId, from).toArray());
  }

  watchBetween(from: LocalDate, to: LocalDate) {
    return this.watch(() => this.db.entries.where('date').between(from, to, true, true).toArray());
  }

  readAll(): Promise<Snapshot> {
    return this.use(() => this.db.transaction('r', this.db.tables, async () => {
      const [habits, entries, categories] = await Promise.all([this.habitsInOrder(), this.db.entries.toArray(), this.categoriesInOrder()]);
      return { habits, entries, categories };
    }));
  }

  async readAllGently(): Promise<Snapshot> {
    const [habits, categories] = await this.use(() => Promise.all([this.habitsInOrder(), this.categoriesInOrder()]));
    const entries: Entry[] = [];
    for (const { id } of habits) for (const entry of await this.use(() => this.logRange(id, null).toArray())) entries.push(entry);
    return { habits, entries, categories };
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
    let removed: HabitsWithEntries | undefined;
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

  putBack({ habits, entries }: HabitsWithEntries) {
    return this.use(() => this.db.transaction('rw', this.db.habits, this.db.entries, async () => {
      await this.db.habits.bulkPut(habits);
      await this.db.entries.bulkPut(entries);
    }));
  }

  updateEntry(habitId: string, date: LocalDate, change: (current: Entry | null) => Entry | null) {
    let tried: { before: Entry | null; after: Entry | null } | undefined;
    return this.use(() => this.db.transaction('rw', this.db.habits, this.db.entries, async () => {
      if (!(await this.db.habits.get(habitId))) throw new Error('This habit no longer exists.');
      const current = (await this.db.entries.get([habitId, date])) ?? null;
      // On a second try, the first one may turn out to have been saved. Adding again would count twice.
      if (tried && isSameEntry(current, tried.after)) return tried.before;
      tried = { before: current, after: change(current) };
      if (tried.after) await this.db.entries.put(tried.after);
      else await this.db.entries.delete([habitId, date]);
      return current;
    }));
  }

  async updateCategories(change: (current: Category[]) => Category[]) {
    // Made once, because a second try may find the change already saved.
    let next: Category[] | undefined;
    await this.use(() => this.db.transaction('rw', this.db.categories, async () => {
      next ??= change(await this.categoriesInOrder());
      await this.db.categories.clear();
      await this.db.categories.bulkAdd(next);
    }));
  }

  replaceAll({ habits, entries, categories }: Snapshot) {
    return this.use(() => this.db.transaction('rw', this.db.tables, async () => {
      await Promise.all(this.db.tables.map((table) => table.clear()));
      await this.db.categories.bulkAdd(categories);
      await this.db.habits.bulkAdd(habits);
      await this.db.entries.bulkAdd(entries);
      // Throwing here, inside the transaction, brings the old data back.
      const [savedHabits, savedEntries, savedCategories] =
        await Promise.all([this.db.habits.count(), this.db.entries.count(), this.db.categories.count()]);
      if (savedHabits !== habits.length || savedEntries !== entries.length || savedCategories !== categories.length)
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
    const copy = old && makeCopy(old.saved, 'upgrade', new Date(), old.version);
    if (copy) await this.copies.save(copy);
    await this.db.open();
  }

  private async habitsInOrder() {
    return (await this.db.habits.toArray()).sort((a, b) => a.order - b.order);
  }

  private async categoriesInOrder() {
    return (await this.db.categories.toArray()).sort((a, b) => a.order - b.order);
  }

  private logRange(habitId: string, from: LocalDate | null) {
    return this.db.entries
      .where('[habitId+date]')
      .between([habitId, from ?? Dexie.minKey], [habitId, Dexie.maxKey], true, true);
  }
}

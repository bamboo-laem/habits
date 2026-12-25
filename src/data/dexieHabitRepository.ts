import Dexie, { liveQuery, type Table } from 'dexie';
import type { Change, HabitRepository, HabitsWithEntries, HabitUpdate, SafetyCopies, Snapshot, Watch } from '../application/ports';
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
    // Habits can be something to avoid. No row changes, but older versions of the app would misread the new ones.
    this.version(4).stores({});
    // Habits can keep the schedules they had before. No row changes here either.
    this.version(5).stores({});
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
  private readonly listeners = new Set<(change: Change) => void>();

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

  async addHabits(make: (existing: Habit[]) => Habit[]) {
    // Made once, so that a second try saves the same habits again and not twice as many.
    let added: Habit[] | undefined;
    return this.report({}, this.use(() => this.db.transaction('rw', this.db.habits, async () => {
      added ??= make(await this.habitsInOrder());
      await this.db.habits.bulkPut(added);
      return added;
    })));
  }

  changeHabit(id: string, change: (current: Habit) => Habit) {
    return this.report({}, this.use(() => this.db.transaction('rw', this.db.habits, async () => {
      const current = await this.db.habits.get(id);
      if (!current) throw new Error('This habit no longer exists.');
      await this.db.habits.put(change(current));
    })));
  }

  deleteHabit(id: string) {
    // Kept from the first try, because a second one may find the habit already gone.
    let removed: HabitsWithEntries | undefined;
    return this.report({ removed: [id] }, this.use(() => this.db.transaction('rw', this.db.habits, this.db.entries, async () => {
      removed ??= {
        habits: await this.db.habits.where('id').equals(id).toArray(),
        entries: await this.logRange(id, null).toArray(),
      };
      await this.db.habits.delete(id);
      await this.logRange(id, null).delete();
      return removed;
    })));
  }

  putBack({ habits, entries }: HabitsWithEntries) {
    return this.report({}, this.use(() => this.db.transaction('rw', this.db.habits, this.db.entries, async () => {
      await this.db.habits.bulkPut(habits);
      await this.db.entries.bulkPut(entries);
    })));
  }

  async updateEntry(habitId: string, date: LocalDate, change: (current: Entry | null) => Entry | null) {
    let tried: { before: Entry | null; after: Entry | null } | undefined;
    const before = await this.use(() => this.db.transaction('rw', this.db.habits, this.db.entries, async () => {
      if (!(await this.db.habits.get(habitId))) throw new Error('This habit no longer exists.');
      const current = (await this.db.entries.get([habitId, date])) ?? null;
      // On a second try, the first one may turn out to have been saved. Adding again would count twice.
      if (tried && isSameEntry(current, tried.after)) return tried.before;
      tried = { before: current, after: change(current) };
      if (tried.after) await this.db.entries.put(tried.after);
      else await this.db.entries.delete([habitId, date]);
      return current;
    }));
    const day = { habitId, date };
    this.tell(tried!.after ? { day } : { day, cleared: [day] });
    return before;
  }

  async updateCategories(change: (current: Category[]) => Category[]) {
    // Made once, because a second try may find the change already saved.
    let next: Category[] | undefined;
    const removed = new Set<string>();
    await this.use(() => this.db.transaction('rw', this.db.categories, async () => {
      const current = await this.categoriesInOrder();
      next ??= change(current);
      for (const { id } of current) if (!next.some((category) => category.id === id)) removed.add(id);
      await this.db.categories.clear();
      await this.db.categories.bulkAdd(next);
    }));
    this.tell({ removed: [...removed] });
  }

  async updateBetween(from: LocalDate, to: LocalDate, change: (entries: Entry[]) => { put?: Entry[]; clear?: Pick<Entry, 'habitId' | 'date'>[] }) {
    // Safe to try twice: what was saved the first time is among the entries that the second is given.
    const cleared = new Map<string, Pick<Entry, 'habitId' | 'date'>>();
    await this.use(() => this.db.transaction('rw', this.db.habits, this.db.entries, async () => {
      const { put = [], clear = [] } = change(await this.db.entries.where('date').between(from, to, true, true).toArray());
      const ids = new Set(await this.db.habits.toCollection().primaryKeys());
      for (const { habitId, date } of clear) cleared.set(`${habitId} ${date}`, { habitId, date });
      await this.db.entries.bulkDelete(clear.map(({ habitId, date }): [string, LocalDate] => [habitId, date]));
      await this.db.entries.bulkPut(put.filter(({ habitId }) => ids.has(habitId)));
    }));
    this.tell({ cleared: [...cleared.values()] });
  }

  async replaceAll({ habits, entries, categories }: Snapshot) {
    const kept = new Set([...habits, ...categories].map(({ id }) => id));
    const removed = new Set<string>();
    const logged = new Set(entries.map(({ habitId, date }) => `${habitId} ${date}`));
    const cleared = new Map<string, Pick<Entry, 'habitId' | 'date'>>();
    await this.use(() => this.db.transaction('rw', this.db.tables, async () => {
      const before = [...(await this.db.habits.toCollection().primaryKeys()), ...(await this.db.categories.toCollection().primaryKeys())];
      for (const id of before) if (!kept.has(id)) removed.add(id);
      for (const [habitId, date] of (await this.db.entries.toCollection().primaryKeys()))
        if (kept.has(habitId) && !logged.has(`${habitId} ${date}`)) cleared.set(`${habitId} ${date}`, { habitId, date });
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
    this.tell({ removed: [...removed], cleared: [...cleared.values()] });
  }

  onChange(listener: (change: Change) => void) {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  readLog(habitId: string) {
    return this.use(() => this.logRange(habitId, null).toArray());
  }

  updateHabit(id: string, months: string[] | 'all', change: (habit: Habit | null, entries: Entry[]) => HabitUpdate) {
    return this.use(() => this.db.transaction('rw', this.db.habits, this.db.entries, async () => {
      const current = (await this.db.habits.get(id)) ?? null;
      const entries = months === 'all'
        ? await this.logRange(id, null).toArray()
        : (await Promise.all(months.map((month) =>
          this.db.entries.where('[habitId+date]').between([id, `${month}-01`], [id, `${month}-31`], true, true).toArray()))).flat();
      const { habit, put = [], clear = [] } = change(current, entries);
      if (habit === null) {
        await this.db.habits.delete(id);
        await this.logRange(id, null).delete();
        return;
      }
      if (habit) await this.db.habits.put(habit);
      await this.db.entries.bulkDelete(clear.map((date): [string, LocalDate] => [id, date]));
      await this.db.entries.bulkPut(put);
    }));
  }

  async receiveCategories(change: (current: Category[]) => Category[]) {
    await this.use(() => this.db.transaction('rw', this.db.categories, async () => {
      const next = change(await this.categoriesInOrder());
      await this.db.categories.clear();
      await this.db.categories.bulkAdd(next);
    }));
  }

  changeId(from: string, to: string) {
    return this.use(() => this.db.transaction('rw', this.db.tables, async () => {
      const category = await this.db.categories.get(from);
      if (category) {
        await this.db.categories.put({ ...category, id: to });
        await this.db.categories.delete(from);
        await this.db.habits.filter((habit) => habit.categoryId === from).modify({ categoryId: to });
      }
      const habit = await this.db.habits.get(from);
      if (!habit) return;
      const entries = await this.logRange(from, null).toArray();
      await this.db.habits.put({ ...habit, id: to });
      await this.db.entries.bulkPut(entries.map((entry) => ({ ...entry, habitId: to })));
      // Throwing here, inside the transaction, brings the old id back.
      if ((await this.logRange(to, null).count()) < entries.length) throw new Error('The phone did not keep every day.');
      await this.logRange(from, null).delete();
      await this.db.habits.delete(from);
    }));
  }

  private tell(change: Change) {
    this.listeners.forEach((listener) => listener(change));
  }

  /** Tells the listeners once the work has been saved. */
  private async report<T>(change: Change, work: Promise<T>): Promise<T> {
    const result = await work;
    this.tell(change);
    return result;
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

import Dexie, { type Table } from 'dexie';
import type { Content, KnownMonth, OnlineState, OnlineStore } from '../application/online/ports';
import { retryIfLost } from './lostConnection';

class OnlineDatabase extends Dexie {
  state!: Table<OnlineState & { key: 'state' }, string>;
  items!: Table<{ id: string; content: Content }, string>;
  months!: Table<KnownMonth, [string, string]>;
  bases!: Table<{ key: string; base: number }, string>;
  removed!: Table<{ key: string }, string>;
  cleared!: Table<{ key: string }, string>;

  constructor(name: string) {
    super(name);
    this.version(1).stores({ state: 'key', items: 'id', months: '[id+month]', bases: 'key', removed: 'key', cleared: 'key' });
  }
}

/** A set of keys. A new one counts at once, also for a backup that runs while it is still being saved. */
class Notes {
  private readonly saving = new Set<string>();

  constructor(private readonly table: Table<{ key: string }, string>, private readonly use: <T>(work: () => Promise<T>) => Promise<T>) {}

  async read() {
    return new Set([...(await this.use(() => this.table.toCollection().primaryKeys())), ...this.saving]);
  }

  async note(keys: string[]) {
    keys.forEach((key) => this.saving.add(key));
    await this.use(() => this.table.bulkPut(keys.map((key) => ({ key }))));
    keys.forEach((key) => this.saving.delete(key));
  }

  drop(keys: string[]) {
    return this.use(() => this.table.bulkDelete(keys));
  }
}

/** A database of its own, so that the one with the habits stays exactly as it is. */
export class DexieOnlineStore implements OnlineStore {
  private readonly db: OnlineDatabase;
  private readonly removals: Notes;
  private readonly clearings: Notes;

  constructor(name = 'habit-tracker-online') {
    this.db = new OnlineDatabase(name);
    const use = <T>(work: () => Promise<T>) => this.use(work);
    this.removals = new Notes(this.db.removed, use);
    this.clearings = new Notes(this.db.cleared, use);
  }

  readState() {
    return this.use(async () => {
      const found = await this.db.state.get('state');
      if (!found) return null;
      const state: OnlineState & { key?: string } = { ...found };
      delete state.key;
      return state;
    });
  }

  saveState(state: OnlineState) {
    return this.use(async () => void (await this.db.state.put({ ...state, key: 'state' })));
  }

  clear() {
    return this.use(() => this.db.transaction('rw', this.db.tables, async () => {
      await Promise.all(this.db.tables.map((table) => table.clear()));
    }));
  }

  forgetContents(state: OnlineState) {
    const { state: states, items, months, bases, removed, cleared } = this.db;
    return this.use(() => this.db.transaction('rw', [states, items, months, bases, removed, cleared], async () => {
      await states.put({ ...state, key: 'state' });
      await Promise.all([items, months, bases, removed, cleared].map((table) => table.clear()));
    }));
  }

  items() {
    return this.use(async () => new Map((await this.db.items.toArray()).map(({ id, content }) => [id, content])));
  }

  saveItem(id: string, content: Content | null) {
    return this.use(() => this.db.transaction('rw', this.db.items, this.db.months, async () => {
      if (content) return void (await this.db.items.put({ id, content }));
      await this.db.items.delete(id);
      await this.monthsOf(id).delete();
    }));
  }

  months(id: string) {
    return this.use(() => this.monthsOf(id).toArray());
  }

  month(id: string, month: string) {
    return this.use(async () => (await this.db.months.get([id, month]))?.days ?? {});
  }

  saveMonths(months: KnownMonth[]) {
    const isEmpty = ({ days }: KnownMonth) => Object.keys(days).length === 0;
    return this.use(() => this.db.transaction('rw', this.db.months, async () => {
      await this.db.months.bulkDelete(months.filter(isEmpty).map(({ id, month }): [string, string] => [id, month]));
      await this.db.months.bulkPut(months.filter((month) => !isEmpty(month)));
    }));
  }

  bases() {
    return this.use(async () => new Map((await this.db.bases.toArray()).map(({ key, base }) => [key, base])));
  }

  saveBases(bases: ReadonlyMap<string, number>) {
    return this.use(async () => void (await this.db.bases.bulkPut([...bases].map(([key, base]) => ({ key, base })))));
  }

  dropBases(keys: string[]) {
    return this.use(() => this.db.bases.bulkDelete(keys));
  }

  removed = () => this.removals.read();
  noteRemoved = (ids: string[]) => this.removals.note(ids);
  dropRemoved = (ids: string[]) => this.removals.drop(ids);
  cleared = () => this.clearings.read();
  noteCleared = (keys: string[]) => this.clearings.note(keys);
  dropCleared = (keys: string[]) => this.clearings.drop(keys);

  private monthsOf(id: string) {
    return this.db.months.where('[id+month]').between([id, Dexie.minKey], [id, Dexie.maxKey], true, true);
  }

  private async use<T>(work: () => Promise<T>): Promise<T> {
    if (!this.db.isOpen()) await this.db.open();
    return retryIfLost(this.db, work);
  }
}

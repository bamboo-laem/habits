import type { Category } from '../../domain/category';
import type { Entry, Habit } from '../../domain/habit';
import type { LocalDate } from '../../domain/localDate';
import { same } from '../../domain/same';
import type { HabitRepository, Watch } from '../ports';
import { isSafeId, safeId } from '../safeId';
import { changedFields, contentOfCategory, contentOfHabit, dayEntryOf, dayKey, isCategory, mergeContent, sameDay, withoutNulls, type Day } from './merge';
import {
  Refused, type BackupServer, type ChangesAnswer, type Content, type DayEntry, type InFlight, type KnownMonth, type MonthDays, type OnlineState,
  type OnlineStore, type PushAnswer, type RemoteItem,
} from './ports';
import { categoryOf, entryOf, habitOf } from './readContent';

/** What the server takes in one push. */
const MAX_ITEMS = 100;
const MAX_DAYS = 500;
/** Enough for changes made while earlier ones are on their way. */
const MAX_ROUNDS = 5;
const MAX_RESTARTS = 3;

/** Which days to compare. Habits and categories are always compared, as they are few. */
export type Scope = 'all' | Day[];

interface Sent {
  number: number;
  habits: ({ id: string; base: number } & ({ set: Content } | { delete: true }))[];
  days: (Day & { base: number; entry: DayEntry | null })[];
}

interface ChangedItem {
  id: string;
  patch: Content | null;
  held: Content | null;
}
type ChangedDay = Day & { entry: DayEntry | null };
interface Changes {
  items: ChangedItem[];
  days: ChangedDay[];
}

const nameOf = (content: Content | null | undefined) => {
  const name = typeof content?.name === 'string' ? content.name : 'a habit';
  return `“${name.length > 40 ? `${name.slice(0, 40)}…` : name}”`;
};

/** The server read the request and will never take it, so repeating it is no use. */
const isRejected = (error: unknown): error is Refused => error instanceof Refused && ['invalid', 'too-large', 'full'].includes(error.code);

interface Parts {
  repository: HabitRepository;
  store: OnlineStore;
  server: BackupServer;
  /** Keeps a copy on the phone, before something is deleted because it was deleted on another device. */
  copyBeforeDeleting: () => Promise<void>;
  now: () => Date;
  onProgress: (sent: number, total: number) => void;
}

const itemKey = (id: string) => `item/${id}`;
const dayOfKey = (key: string): Day[] => {
  const [kind, habitId, date] = key.split('/');
  return kind === 'day' ? [{ habitId: habitId!, date: date as LocalDate }] : [];
};
const monthOf = (date: LocalDate) => date.slice(0, 7);
const dateOf = (month: string, day: string) => `${month}-${day}` as LocalDate;

/** What a watch finds at this moment. */
const now = <T>(watch: Watch<T>) => new Promise<T>((resolve, reject) => {
  // Stopped a moment later, because the function that stops it may not be there yet.
  const end = () => queueMicrotask(() => stop());
  const stop = watch((data) => { end(); resolve(data); }, (error) => { end(); reject(error instanceof Error ? error : new Error(String(error))); });
});

/** Map.groupBy, which iPhones have only since iOS 17.4. */
function groupBy<T>(items: T[], keyOf: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const group = groups.get(keyOf(item));
    if (group) group.push(item);
    else groups.set(keyOf(item), [item]);
  }
  return groups;
}

function monthsOf(entries: Entry[]): Map<string, MonthDays> {
  const months = new Map<string, MonthDays>();
  for (const entry of entries) {
    // Such a row shows nowhere, is in no backup file, and the server would refuse it.
    if (!(entry.value > 0) && !entry.skipped) continue;
    const month = monthOf(entry.date);
    const days = months.get(month) ?? {};
    days[entry.date.slice(8)] = dayEntryOf(entry);
    months.set(month, days);
  }
  return months;
}

/** The server's database was put back, or this is another account. */
class StartOver extends Error {}

/**
 * Brings the phone and the online backup together. It compares the phone with what the server was last known to hold,
 * so nothing has to be noted while the user taps. The rules it follows are in the README of the server.
 *
 * The phone is changed first and the notes about the server after that. If the app is closed in between, the next run
 * sees a change that the server already has, and nothing is lost.
 */
export async function sync(state: OnlineState, scope: Scope, parts: Parts): Promise<OnlineState> {
  const run = new Run(state, parts);
  for (let restarts = 0; ; restarts++) {
    try {
      return await run.go(restarts === 0 ? scope : 'all');
    } catch (error) {
      const code = error instanceof StartOver ? 'start-over' : error instanceof Refused ? error.code : '';
      if (restarts === MAX_RESTARTS || !['start-over', 'push-number', 'unknown-habit'].includes(code)) throw error;
      if (code === 'push-number') await run.renumber();
      else await run.startOver();
    }
  }
}

class Run {
  private hasCopy = false;
  /** While news is being saved, what was changed here before it counts as made without that news. */
  private pullBase: number | null = null;
  /** What the server will not take, by key, with the name to show. The rest is backed up without it. */
  private readonly rejected = new Map<string, string>();

  /** Habits that are not online at all, so their days cannot go either. */
  private readonly unsent = new Set<string>();

  constructor(private state: OnlineState, private readonly parts: Parts) {}

  async go(scope: Scope): Promise<OnlineState> {
    const { store } = this.parts;
    let next: Scope = this.state.joined ? scope : 'all';
    if (this.state.inFlight) {
      await this.sendAgain(this.state.inFlight);
      // Read before anything else is compared. A deletion that was undone here meanwhile would look like one made elsewhere.
      await this.pull();
    }
    // Nothing here can be an old copy. Said now, or a tap would count as one if the app closes during the first download.
    if (!this.state.joined && (await this.isEmpty())) await this.save({ joined: true });
    await this.checkJoined();
    if (!this.state.joined) next = 'all';
    for (let round = 0; round < MAX_ROUNDS; round++) {
      const changes = await this.collect(next);
      try {
        await this.push(changes);
      } catch (error) {
        // Nothing more fits, but news from other devices still does.
        if (error instanceof Refused && error.code === 'full') await this.pull();
        throw error;
      }
      await this.pull();
      const waiting = await store.bases();
      if (this.rejected.size > 0 && [...waiting.keys()].every((key) => (this.rejected.has(key) || this.unsent.has(key.split('/')[1]!)))) {
        await this.save({ joined: true });
        throw new Error(`${[...this.rejected.values()].join(', ')} cannot be backed up, because something in it is too long or not valid. Everything else is backed up.`);
      }
      if (waiting.size === 0) {
        // Something that came back because it was missing here has been read by now.
        await this.save({ joined: true, doneAt: this.parts.now().toISOString() });
        return this.state;
      }
      next = this.state.joined ? [...waiting.keys()].flatMap(dayOfKey) : 'all';
    }
    throw new Error('Something keeps changing. The backup will try again.');
  }

  /** It was empty, but a file was put on it before the first download was done. That file is an old copy after all. */
  private async checkJoined() {
    const { joined, doneAt, cursor, mustReadAll } = this.state;
    if (!joined || doneAt !== null || (cursor > 0 && !mustReadAll)) return;
    const { repository, store } = this.parts;
    const [known, habits, categories] = await Promise.all([store.items(), now(repository.watchHabits), now(repository.watchCategories)]);
    if ([...habits, ...categories].some(({ id }) => !known.has(id))) await this.save({ joined: false });
  }

  private async isEmpty() {
    const { repository } = this.parts;
    const [habits, categories] = await Promise.all([now(repository.watchHabits), now(repository.watchCategories)]);
    return habits.length + categories.length === 0;
  }

  async startOver() {
    this.state = { ...this.state, cursor: 0, inFlight: null, joined: false, mustReadAll: false };
    await this.parts.store.forgetContents(this.state);
  }

  async renumber() {
    await this.save({ number: 0, inFlight: null });
    await this.pull();
  }

  private async save(change: Partial<OnlineState>) {
    this.state = { ...this.state, ...change };
    await this.parts.store.saveState(this.state);
  }

  /** The revision that this phone knew when it made a change that is noticed now. */
  private get base() {
    if (this.pullBase !== null) return this.pullBase;
    return this.state.joined ? this.state.cursor : 0;
  }

  // ---- What the server does not have yet

  private async collect(scope: Scope): Promise<Changes> {
    const { repository, store } = this.parts;
    if (scope === 'all') await this.fixIds();
    // Read first. What the user deletes or clears from here on is noted after this, and those notes must stay.
    const [removedBefore, clearedBefore] = await Promise.all([store.removed(), store.cleared()]);
    const notesOf = groupBy([...clearedBefore].flatMap(dayOfKey), ({ habitId }) => habitId);
    const [habits, categories] = await Promise.all([now(repository.watchHabits), now(repository.watchCategories)]);
    const held = new Map([
      ...habits.map((habit) => [habit.id, contentOfHabit(habit)] as const),
      ...categories.map((category) => [category.id, contentOfCategory(category)] as const),
    ]);
    const [known, removed] = await Promise.all([store.items(), store.removed()]);

    const items: Changes['items'] = [];
    for (const [id, content] of held) {
      const patch = changedFields(known.get(id), content);
      if (Object.keys(patch).length > 0) items.push({ id, patch, held: content });
    }
    for (const id of known.keys()) {
      if (held.has(id)) continue;
      if (removed.has(id)) items.push({ id, patch: null, held: null });
      else {
        // Gone, but not by the user's hand. The phone lost it, so it is fetched and never deleted from the backup.
        await this.save({ mustReadAll: true });
        await store.saveItem(id, null);
      }
    }
    // An undone deletion, or something that was never uploaded.
    await store.dropRemoved([...removedBefore].filter((id) => held.has(id) || !known.has(id)));

    // Notes that no longer mean anything: the day was logged again, or is not online. Kept, they could delete it much later.
    const stale = [...notesOf].filter(([id]) => !held.has(id) && !known.has(id)).flatMap(([, notes]) => notes.map(dayKey));
    const days: Changes['days'] = [];
    /** Of what is sent, the keys of what was seen online. Even before all is joined, it was changed with that in view. */
    const seen = new Set(items.filter(({ id }) => known.has(id)).map(({ id }) => itemKey(id)));
    const wanted = scope === 'all' ? null : groupBy(scope, ({ habitId }) => habitId);
    for (const { id } of habits) {
      const only = wanted?.get(id);
      if (wanted && !only) continue;
      const local = monthsOf(await repository.readLog(id));
      const online = new Map((await store.months(id)).map(({ month, days: all }) => [month, all]));
      for (const { date } of notesOf.get(id) ?? [])
        if (local.get(monthOf(date))?.[date.slice(8)] || !online.get(monthOf(date))?.[date.slice(8)]) stale.push(dayKey({ habitId: id, date }));
      const dates = only ? new Set(only.map(({ date }) => date)) : null;
      const missing: LocalDate[] = [];
      for (const month of [...new Set([...local.keys(), ...online.keys()])].sort()) {
        const [here, there] = [local.get(month) ?? {}, online.get(month) ?? {}];
        for (const day of new Set([...Object.keys(here), ...Object.keys(there)])) {
          const date = dateOf(month, day);
          if ((dates && !dates.has(date)) || sameDay(here[day], there[day])) continue;
          if (there[day]) seen.add(dayKey({ habitId: id, date }));
          if (here[day]) days.push({ habitId: id, date, entry: here[day] });
          else missing.push(date);
        }
      }
      if (missing.length > 0) days.push(...await this.clearedOnes(id, missing, online));
    }

    await store.dropCleared(stale);
    await this.noteBases([...items.map(({ id }) => itemKey(id)), ...days.map(dayKey)], scope === 'all' ? 'all' : scope.map(dayKey), seen);
    return { items, days };
  }

  /** Of the days that are gone here, those that the user cleared. The phone lost the others, so they are fetched again. */
  private async clearedOnes(habitId: string, missing: LocalDate[], online: Map<string, MonthDays>): Promise<ChangedDay[]> {
    const { store } = this.parts;
    const cleared = await store.cleared();
    const lost = missing.filter((date) => !cleared.has(dayKey({ habitId, date })));
    if (lost.length > 0) {
      await this.save({ mustReadAll: true });
      const months = [...new Set(lost.map(monthOf))].map((month) => ({ id: habitId, month, days: { ...online.get(month) } }));
      for (const { month, days } of months) for (const date of lost) if (monthOf(date) === month) delete days[date.slice(8)];
      await store.saveMonths(months);
    }
    return missing.filter((date) => cleared.has(dayKey({ habitId, date }))).map((date) => ({ habitId, date, entry: null }));
  }

  /** Remembers what was known when each change was made, and forgets the changes that were taken back. */
  private async noteBases(waiting: string[], compared: 'all' | string[], seen: Set<string>) {
    const { store } = this.parts;
    const bases = await store.bases();
    const still = new Set(waiting);
    const looked = compared === 'all' ? null : new Set(compared);
    await store.dropBases([...bases.keys()].filter((key) => !still.has(key) && (!looked || looked.has(key) || key.startsWith('item/'))));
    // A first upload is all base 0, and noting that for every day would take longer than the upload.
    const { joined, cursor } = this.state;
    const noted = waiting.filter((key) => !bases.has(key) && (joined || seen.has(key)));
    await store.saveBases(new Map(noted.map((key) => [key, seen.has(key) ? Math.max(1, cursor) : cursor])));
  }

  private async fixIds() {
    const { repository } = this.parts;
    const [habits, categories] = await Promise.all([now(repository.watchHabits), now(repository.watchCategories)]);
    for (const { id } of [...categories, ...habits]) if (!isSafeId(id)) await repository.changeId(id, await safeId(id));
  }

  // ---- Sending

  private async push({ items: all, days }: Changes) {
    const items = all.filter(({ id }) => !this.rejected.has(itemKey(id)));
    const bases = await this.parts.store.bases();
    const total = items.length + days.length;
    let sent = 0;
    while (sent < total) {
      const habits = items.slice(sent, sent + MAX_ITEMS);
      const from = Math.max(0, sent - items.length);
      // A day can only follow its habit.
      const rest = sent + habits.length >= items.length ? days.slice(from, from + MAX_DAYS) : [];
      await this.sendOrSplit(habits, rest, bases);
      sent += habits.length + rest.length;
      this.parts.onProgress(sent, total);
    }
  }

  /** If the server rejects it, halves it until the part that is wrong stands alone. That one is left out. */
  private async sendOrSplit(items: ChangedItem[], allDays: ChangedDay[], bases: Map<string, number>): Promise<void> {
    const days = allDays.filter((day) => !this.rejected.has(dayKey(day)) && !this.unsent.has(day.habitId));
    if (items.length + days.length === 0) return;
    const body: Sent = {
      number: this.state.number + 1,
      habits: items.map(({ id, patch }) => {
        const base = bases.get(itemKey(id)) ?? this.base;
        return patch ? { id, base, set: patch } : { id, base, delete: true };
      }),
      days: days.map((day) => ({ habitId: day.habitId, date: day.date, base: bases.get(dayKey(day)) ?? this.base, entry: day.entry })),
    };
    const inFlight = { text: JSON.stringify(body), held: Object.fromEntries(items.map(({ id, held }) => [id, held])) };
    // Saved before it is sent, so that a retry repeats it word for word.
    await this.save({ number: body.number, inFlight });
    try {
      return await this.send(inFlight);
    } catch (error) {
      if (!isRejected(error)) throw error;
      // Nothing of a rejected push is stored, so it can be forgotten.
      await this.save({ inFlight: null });
      if (error.code === 'full') throw error;
    }
    if (items.length + days.length === 1) {
      const [item, day] = [items[0], days[0]];
      const known = await this.parts.store.items();
      if (item) {
        this.rejected.set(itemKey(item.id), nameOf(item.held));
        if (!known.has(item.id)) this.unsent.add(item.id);
      } else if (day) this.rejected.set(dayKey(day), `${nameOf(known.get(day.habitId))} on ${day.date}`);
      return;
    }
    const half = Math.ceil((items.length + days.length) / 2);
    await this.sendOrSplit(items.slice(0, half), days.slice(0, Math.max(0, half - items.length)), bases);
    await this.sendOrSplit(items.slice(half), days.slice(Math.max(0, half - items.length)), bases);
  }

  private async sendAgain(inFlight: InFlight) {
    try {
      await this.send(inFlight);
    } catch (error) {
      if (!isRejected(error)) throw error;
      // The comparison that follows finds the same changes, and leaves out what is wrong.
      await this.save({ inFlight: null });
    }
  }

  private async send(inFlight: InFlight) {
    const answer = await this.parts.server.push(this.state.token, inFlight.text);
    this.checkAccount(answer);
    const sent = JSON.parse(inFlight.text) as Sent;
    const sentItems = new Map(sent.habits.map((item) => [item.id, item]));
    const known = await this.parts.store.items();
    for (const item of answer.habits) {
      const request = sentItems.get(item.id);
      if (!request) await this.receiveItem(item, known.get(item.id));
      else if ('delete' in request) await this.receiveAfterDeleting(item);
      else await this.receiveItem(item, inFlight.held[item.id] ?? undefined);
    }
    await this.receiveSentDays(sent, answer);
    await this.save({ inFlight: null, ...(answer.previous === this.state.cursor ? { cursor: answer.revision } : {}) });
  }

  private checkAccount({ account }: { account: string }) {
    if (account === this.state.account) return;
    this.state = { ...this.state, account };
    throw new StartOver();
  }

  private async receiveAfterDeleting(item: RemoteItem) {
    const { store } = this.parts;
    // Refused, because another device had made it anew. Its days are no longer here.
    if (!item.deleted) await this.save({ mustReadAll: true });
    await store.dropBases([itemKey(item.id)]);
    await store.saveItem(item.id, null);
    await store.dropRemoved([item.id]);
  }

  /** Takes over what the server made of the days that were sent, except for those that changed again meanwhile. */
  private async receiveSentDays(sent: Sent, answer: PushAnswer) {
    const { repository, store } = this.parts;
    const requests = new Map(sent.days.map((day) => [dayKey(day), day.entry]));
    const gone = new Set(answer.habits.filter(({ deleted }) => deleted).map(({ id }) => id));
    const settled: string[] = sent.days.filter(({ habitId }) => gone.has(habitId)).map(dayKey);
    for (const [habitId, days] of groupBy(answer.days, (day) => day.habitId)) {
      if (gone.has(habitId)) continue;
      const months = [...new Set(days.map(({ date }) => monthOf(date)))];
      let same: string[] = [];
      await repository.updateHabit(habitId, months, (habit, entries) => {
        same = [];
        const put: Entry[] = [];
        const clear: LocalDate[] = [];
        if (!habit) return {};
        const here = new Map(entries.map((entry) => [entry.date, entry]));
        for (const { date, entry } of days) {
          const key = dayKey({ habitId, date });
          const local = here.get(date);
          const held = local ? dayEntryOf(local) : null;
          if (!sameDay(held, requests.get(key)) && !sameDay(held, entry)) continue;
          same.push(key);
          if (sameDay(held, entry)) continue;
          if (entry) put.push(entryOf(habitId, date, entry));
          else clear.push(date);
        }
        return { put, clear };
      });
      const known: KnownMonth[] = [];
      for (const month of months) {
        const all = { ...(await store.month(habitId, month)) };
        for (const { date, entry } of days) {
          if (monthOf(date) !== month) continue;
          if (entry) all[date.slice(8)] = entry;
          else delete all[date.slice(8)];
        }
        known.push({ id: habitId, month, days: all });
      }
      await store.saveMonths(known);
      settled.push(...same);
    }
    await store.dropBases(settled);
    await store.dropCleared(sent.days.filter(({ entry }) => !entry).map(dayKey).filter((key) => settled.includes(key)));
  }

  // ---- Receiving

  private async pull() {
    const { server, store } = this.parts;
    const after = this.state.mustReadAll ? 0 : this.state.cursor;
    const items = new Map<string, RemoteItem>();
    const months = new Map<string, Map<string, MonthDays>>();
    let page: ChangesAnswer | undefined;
    // All of it is fetched before any of it is saved, so that no screen shows half a history.
    do {
      page = await server.changes(this.state.token, after, page?.next ?? null);
      this.checkAccount(page);
      for (const item of page.habits) items.set(item.id, { ...items.get(item.id), ...item });
      for (const { habitId, month, days } of page.months) {
        const all = months.get(habitId) ?? new Map<string, MonthDays>();
        const inMonth: MonthDays = {};
        for (const { date, ...entry } of days) inMonth[date.slice(8)] = entry;
        all.set(month, inMonth);
        months.set(habitId, all);
      }
    } while (page.next);

    // Noted before anything is saved, so that what the user does next counts as done with it in view, even if this is
    // cut off. In that case everything is read again.
    this.pullBase = null;
    await this.checkJoined();
    // Never 0, or a tap on a habit that is on screen before its days would count as an old copy.
    this.pullBase = this.state.joined && page.revision > 0 ? Math.max(1, this.base) : this.base;
    if (after === 0) await this.save({ cursor: page.revision, mustReadAll: true });

    const known = await store.items();
    for (const item of items.values()) await this.receiveItem(item, known.get(item.id));
    for (const id of new Set([...months.keys(), ...[...items.values()].filter(({ replace, deleted }) => replace && !deleted).map((item) => item.id)]))
      if (!items.get(id)?.deleted) await this.receiveMonths(id, months.get(id) ?? new Map<string, MonthDays>(), !!items.get(id)?.replace);
    await this.save({ cursor: page.revision, mustReadAll: false });
    this.pullBase = null;
  }

  /** `base` is what the phone held when it last agreed with the server, or what it sent. */
  private async receiveItem(item: RemoteItem, base: Content | undefined) {
    const { store } = this.parts;
    const { id, deleted } = item;
    const remote = item.habit && withoutNulls(item.habit);
    if (deleted || !remote) {
      // Without a base, this is a habit that was put back here and has not been uploaded again.
      if (base) await this.deleteHere(id, base);
      return store.saveItem(id, null);
    }
    const isRemoved = (await store.removed()).has(id);
    const isSettled = await (isCategory(remote) ? this.updateCategory(id, base, remote, isRemoved) : this.updateHabit(id, base, remote, isRemoved));
    if (isSettled) await store.dropBases([itemKey(id)]);
    else await this.keepBase(itemKey(id));
    await store.saveItem(id, remote);
  }

  /** Resolves to whether the phone now holds the same as the server. */
  private async updateHabit(id: string, base: Content | undefined, remote: Content, isRemoved: boolean) {
    let isSettled = false;
    await this.parts.repository.updateHabit(id, [], (current: Habit | null) => {
      if (!current) {
        // With a base, it was here a moment ago. The next comparison finds out whether it was deleted or lost.
        const isGone = isRemoved || !!base;
        isSettled = !isGone;
        return isGone ? {} : { habit: habitOf(id, remote) };
      }
      const held = contentOfHabit(current);
      const merged = mergeContent(base, held, remote);
      isSettled = same(contentOfHabit(habitOf(id, merged)), contentOfHabit(habitOf(id, remote)));
      return same(merged, held) ? {} : { habit: habitOf(id, merged) };
    });
    return isSettled;
  }

  private async updateCategory(id: string, base: Content | undefined, remote: Content, isRemoved: boolean) {
    let isSettled = false;
    await this.parts.repository.receiveCategories((current) => {
      const mine = current.find((category) => category.id === id);
      if (!mine && (isRemoved || base)) return current;
      const merged = mine ? mergeContent(base, contentOfCategory(mine), remote) : remote;
      const next: Category = categoryOf(id, merged);
      isSettled = same(contentOfCategory(next), contentOfCategory(categoryOf(id, remote)));
      return [...current.filter((category) => category.id !== id), next];
    });
    return isSettled;
  }

  /** Something changed here since then is kept, and offered to the server again. */
  private async deleteHere(id: string, base: Content) {
    const { repository, copyBeforeDeleting } = this.parts;
    if (isCategory(base)) {
      await repository.receiveCategories((current) => current.filter((category) => category.id !== id || !same(contentOfCategory(category), base)));
      return;
    }
    const isHere = (await now(repository.watchHabits)).some((habit) => habit.id === id);
    if (!isHere) return;
    if (!this.hasCopy) await copyBeforeDeleting();
    this.hasCopy = true;
    let isKept = false;
    await repository.updateHabit(id, [], (current) => {
      isKept = !!current && !same(contentOfHabit(current), base);
      return current && !isKept ? { habit: null } : {};
    });
    if (isKept) await this.keepBase(itemKey(id));
  }

  /** Each month replaces what the phone has for it, except for days that were changed here. */
  private async receiveMonths(id: string, remote: Map<string, MonthDays>, replacesAll: boolean) {
    const { repository, store } = this.parts;
    const known = new Map((await store.months(id)).map(({ month, days }) => [month, days]));
    let kept: string[] = [];
    let isHere = false;
    await repository.updateHabit(id, replacesAll ? 'all' : [...remote.keys()], (habit, entries) => {
      kept = [];
      isHere = habit !== null;
      if (!habit) return {};
      const put: Entry[] = [];
      const clear: LocalDate[] = [];
      const local = monthsOf(entries);
      for (const month of new Set([...remote.keys(), ...local.keys()])) {
        const [here, before, there] = [local.get(month) ?? {}, known.get(month) ?? {}, remote.get(month) ?? {}];
        for (const day of new Set([...Object.keys(here), ...Object.keys(before), ...Object.keys(there)])) {
          if (sameDay(here[day], there[day])) continue;
          const date = dateOf(month, day);
          if (!sameDay(here[day], before[day])) kept.push(dayKey({ habitId: id, date }));
          else if (there[day]) put.push(entryOf(id, date, there[day]));
          else clear.push(date);
        }
      }
      return { put, clear };
    });
    // Deleted here, and about to be deleted there.
    if (!isHere) return;
    await this.keepBase(...kept);
    const gone = replacesAll ? [...known.keys()].filter((month) => !remote.has(month)).map((month) => ({ id, month, days: {} })) : [];
    await store.saveMonths([...gone, ...[...remote].map(([month, days]) => ({ id, month, days }))]);
  }

  /** Before the cursor moves on, or the server would think that this change was made with its news in view. */
  private async keepBase(...keys: string[]) {
    const { store } = this.parts;
    const bases = await store.bases();
    await store.saveBases(new Map(keys.filter((key) => !bases.has(key)).map((key) => [key, this.base])));
  }
}

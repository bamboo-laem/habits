import { isDone, isDue, isSkipped, validateDraft, type Entry, type Habit, type HabitDraft } from '../domain/habit';
import { eachDay, type LocalDate } from '../domain/localDate';
import { same } from '../domain/same';
import { withSchedule } from '../domain/schedule';
import { isWave, waveForNewHabit } from '../domain/spectrum';
import type { HabitRepository, HabitsWithEntries } from './ports';
import type { SafetyService } from './safetyService';

// Adding 0.1 three times should show 0.3, not 0.30000000000000004.
const tidy = (value: number) => Math.round(value * 100) / 100;

type Optional = 'wave' | 'categoryId' | 'cue';

/** What the draft leaves out comes from `otherwise`. */
const optional = (draft: HabitDraft, otherwise: Pick<Habit, Optional>): Pick<Habit, Optional> => ({
  wave: draft.wave ?? otherwise.wave,
  categoryId: draft.categoryId === undefined ? otherwise.categoryId : draft.categoryId,
  cue: draft.cue?.trim() ?? otherwise.cue,
});

function clean(draft: HabitDraft): Omit<HabitDraft, Optional> {
  const { icon, wave, kind, schedule, avoid } = draft;
  if (Object.keys(validateDraft(draft)).length > 0 || (wave !== undefined && !isWave(wave))) throw new Error('This habit is not valid.');
  const shared = { name: draft.name.trim(), icon, kind, schedule, ...(avoid && { avoid }) };
  return kind === 'check'
    ? { ...shared, unit: '', target: 1, step: 1, display: 'grid' }
    : { ...shared, unit: draft.unit.trim(), target: draft.target, step: draft.step, display: draft.display };
}

/** What a day held before a change, for undoing it. */
export interface DayBefore {
  habitId: string;
  date: LocalDate;
  entry: Entry | null;
}

/** Days that were skipped, or whose skip was taken back, for undoing it. */
export interface SkippedDays {
  from: LocalDate;
  to: LocalDate;
  skips: Entry[];
}

const keyOf = ({ habitId, date }: Pick<Entry, 'habitId' | 'date'>) => `${habitId} ${date}`;

/** An amount that rounds to nothing clears the day. Any other replaces a skip. */
function amountEntry(habit: Habit, date: LocalDate, amount: number, current: Entry | null): Entry | null {
  const value = tidy(amount);
  return value === 0 ? null : { habitId: habit.id, date, value, target: current?.target ?? habit.target };
}

/** Every method is async, so that a refusal reaches the caller the same way as a failed save. */
export class HabitService {
  constructor(
    private readonly repository: HabitRepository,
    private readonly safety: SafetyService,
    private readonly newId: () => string,
  ) {}

  /** Returns the ids of the new habits, in order. */
  async create(drafts: HabitDraft[], today: LocalDate): Promise<string[]> {
    const added = await this.repository.addHabits((existing) => {
      const next = Math.max(-1, ...existing.map((h) => h.order)) + 1;
      // Archived habits count too: they keep their place for when they come back.
      const used = [...existing, ...drafts].flatMap((h) => h.wave ?? []);
      return drafts.map((draft, i) => {
        const chosen = optional(draft, { wave: waveForNewHabit(used), categoryId: null, cue: '' });
        used.push(chosen.wave);
        return { ...clean(draft), ...chosen, id: this.newId(), createdOn: today, order: next + i, archived: false };
      });
    });
    return added.map((h) => h.id);
  }

  /** A new schedule holds from today on. */
  async edit(habit: Habit, draft: HabitDraft, today: LocalDate) {
    // Entries mean different things for each kind, and for something to avoid, so an existing habit stays what it is.
    await this.change(habit, { ...clean({ ...draft, kind: habit.kind, avoid: habit.avoid }), ...optional(draft, habit) }, today);
  }

  async setArchived(habit: Habit, archived: boolean) {
    await this.repository.changeHabit(habit.id, (current) => ({ ...current, archived }));
  }

  /** Saves only what differs from the habit as the user saw it. The rest may have changed on another device since. */
  private async change(seen: Habit, next: Partial<Habit>, today: LocalDate) {
    const { schedule, ...changed } = Object.fromEntries(Object.entries(next).filter(([field, value]) => !same(value, seen[field as keyof Habit]))) as Partial<Habit>;
    await this.repository.changeHabit(seen.id, (current) =>
      ({ ...(schedule ? withSchedule(current, schedule, today) : current), ...changed }));
  }

  /** Resolves to what undoDelete needs to bring the habit back. */
  async delete({ id }: Pick<Habit, 'id'>): Promise<HabitsWithEntries> {
    await this.safety.copyNow('delete');
    return this.repository.deleteHabit(id);
  }

  async undoDelete(removed: HabitsWithEntries) {
    await this.repository.putBack(removed);
  }

  /** Of something to avoid, this saves or takes back a slip. A skipped day goes back to one without a slip. */
  toggle(habit: Habit, date: LocalDate) {
    return this.changeDay(habit.id, date, (current) =>
      isDone(current) || (habit.avoid && isSkipped(current)) ? null : { habitId: habit.id, date, value: habit.target, target: habit.target });
  }

  /** Reaches the goal of an amount at once. More than the goal stays as it is. */
  finish(habit: Habit, date: LocalDate) {
    return this.changeDay(habit.id, date, (current) =>
      isDone(current) ? current : amountEntry(habit, date, current?.target ?? habit.target, current));
  }

  async setAmount(habit: Habit, date: LocalDate, value: number) {
    if (!Number.isFinite(value) || value < 0) throw new Error('An amount must be 0 or more.');
    return this.changeDay(habit.id, date, (current) => amountEntry(habit, date, value, current));
  }

  /** A skip replaces what was logged that day. Taking a skip back leaves the day empty. */
  setSkipped(habit: Habit, date: LocalDate, skipped: boolean) {
    return this.changeDay(habit.id, date, (current) => {
      if (skipped) return { habitId: habit.id, date, value: 0, target: current?.target ?? habit.target, skipped: true };
      return isSkipped(current) ? null : current;
    });
  }

  async undoDay({ habitId, date, entry }: DayBefore) {
    await this.repository.updateEntry(habitId, date, () => entry);
  }

  /** Skips each day on which a habit is due and nothing was logged. Resolves to what was skipped. */
  async skipDays(habits: Habit[], from: LocalDate, to: LocalDate): Promise<SkippedDays> {
    const skips = habits.filter(({ archived }) => !archived).flatMap((habit) =>
      eachDay(from, to).filter((date) => date >= habit.createdOn && isDue(habit, date))
        .map((date): Entry => ({ habitId: habit.id, date, value: 0, target: habit.target, skipped: true })));
    return { from, to, skips: await this.putSkips({ from, to, skips }) };
  }

  /** Takes back the skips of these days. Resolves to those it took back. */
  async unskipDays(habits: Habit[], from: LocalDate, to: LocalDate): Promise<SkippedDays> {
    const ids = new Set(habits.map(({ id }) => id));
    // Kept from the first try, because a second one finds them gone.
    let skips: Entry[] | undefined;
    await this.repository.updateBetween(from, to, (entries) => {
      skips ??= entries.filter((entry) => ids.has(entry.habitId) && isSkipped(entry));
      return { clear: skips };
    });
    return { from, to, skips: skips! };
  }

  /** A day that was logged in the meantime stays as it is. */
  async undoSkipDays({ from, to, skips }: SkippedDays) {
    const keys = new Set(skips.map(keyOf));
    await this.repository.updateBetween(from, to, (entries) => ({ clear: entries.filter((entry) => keys.has(keyOf(entry)) && isSkipped(entry)) }));
  }

  async undoUnskipDays(days: SkippedDays) {
    await this.putSkips(days);
  }

  private async putSkips({ from, to, skips }: SkippedDays): Promise<Entry[]> {
    // Kept from the first try, since a second one would find its own skips and call them older ones.
    let put: Entry[] | undefined;
    await this.repository.updateBetween(from, to, (entries) => {
      const taken = new Set(entries.map(keyOf));
      const free = skips.filter((skip) => !taken.has(keyOf(skip)));
      put ??= free;
      return { put: free };
    });
    return put!;
  }

  /** Resolves to what undoDay needs. */
  private async changeDay(habitId: string, date: LocalDate, change: (current: Entry | null) => Entry | null): Promise<DayBefore> {
    return { habitId, date, entry: await this.repository.updateEntry(habitId, date, change) };
  }
}

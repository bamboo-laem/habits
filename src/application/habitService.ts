import { isDone, isSkipped, validateDraft, type Entry, type Habit, type HabitDraft } from '../domain/habit';
import type { LocalDate } from '../domain/localDate';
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
  const { icon, wave, kind, schedule } = draft;
  if (Object.keys(validateDraft(draft)).length > 0 || (wave !== undefined && !isWave(wave))) throw new Error('This habit is not valid.');
  const shared = { name: draft.name.trim(), icon, kind, schedule };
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

  async edit(habit: Habit, draft: HabitDraft) {
    // Entries mean different things for each kind, so an existing habit keeps the one it has.
    await this.repository.saveHabits([{ ...habit, ...clean({ ...draft, kind: habit.kind }), ...optional(draft, habit) }]);
  }

  async setArchived(habit: Habit, archived: boolean) {
    await this.repository.saveHabits([{ ...habit, archived }]);
  }

  /** Resolves to what undoDelete needs to bring the habit back. */
  async delete({ id }: Pick<Habit, 'id'>): Promise<HabitsWithEntries> {
    await this.safety.copyNow('delete');
    return this.repository.deleteHabit(id);
  }

  async undoDelete(removed: HabitsWithEntries) {
    await this.repository.putBack(removed);
  }

  toggle(habit: Habit, date: LocalDate) {
    return this.changeDay(habit.id, date, (current) =>
      isDone(current) ? null : { habitId: habit.id, date, value: habit.target, target: habit.target });
  }

  addStep(habit: Habit, date: LocalDate) {
    return this.changeDay(habit.id, date, (current) => amountEntry(habit, date, (current?.value ?? 0) + habit.step, current));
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

  /** Resolves to what undoDay needs. */
  private async changeDay(habitId: string, date: LocalDate, change: (current: Entry | null) => Entry | null): Promise<DayBefore> {
    return { habitId, date, entry: await this.repository.updateEntry(habitId, date, change) };
  }
}

import { isDone, validateDraft, type Entry, type Habit, type HabitDraft } from '../domain/habit';
import type { LocalDate } from '../domain/localDate';
import { isWave, waveForNewHabit } from '../domain/spectrum';
import type { HabitRepository, Snapshot } from './ports';
import type { SafetyService } from './safetyService';

// Adding 0.1 three times should show 0.3, not 0.30000000000000004.
const tidy = (value: number) => Math.round(value * 100) / 100;

function clean(draft: HabitDraft): Omit<HabitDraft, 'wave'> {
  const { icon, wave, kind, schedule } = draft;
  if (Object.keys(validateDraft(draft)).length > 0 || (wave !== undefined && !isWave(wave))) throw new Error('This habit is not valid.');
  const shared = { name: draft.name.trim(), icon, kind, schedule };
  return kind === 'check'
    ? { ...shared, unit: '', target: 1, step: 1, display: 'grid' }
    : { ...shared, unit: draft.unit.trim(), target: draft.target, step: draft.step, display: draft.display };
}

/** An amount that rounds to nothing clears the day. */
function amountEntry(habit: Habit, date: LocalDate, amount: number, current: Entry | undefined): Entry | null {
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
        const wave = draft.wave ?? waveForNewHabit(used);
        used.push(wave);
        return { ...clean(draft), wave, id: this.newId(), createdOn: today, order: next + i, archived: false };
      });
    });
    return added.map((h) => h.id);
  }

  async edit(habit: Habit, draft: HabitDraft) {
    // Entries mean different things for each kind, so an existing habit keeps the one it has.
    await this.repository.saveHabits([{ ...habit, ...clean({ ...draft, kind: habit.kind }), wave: draft.wave ?? habit.wave }]);
  }

  async setArchived(habit: Habit, archived: boolean) {
    await this.repository.saveHabits([{ ...habit, archived }]);
  }

  /** Resolves to what undoDelete needs to bring the habit back. */
  async delete({ id }: Pick<Habit, 'id'>): Promise<Snapshot> {
    await this.safety.copyNow('delete');
    return this.repository.deleteHabit(id);
  }

  async undoDelete(removed: Snapshot) {
    await this.repository.putBack(removed);
  }

  async toggle(habit: Habit, date: LocalDate) {
    await this.repository.updateEntry(habit.id, date, (current) =>
      isDone(current) ? null : { habitId: habit.id, date, value: habit.target, target: habit.target });
  }

  async addStep(habit: Habit, date: LocalDate) {
    await this.repository.updateEntry(habit.id, date, (current) =>
      amountEntry(habit, date, (current?.value ?? 0) + habit.step, current));
  }

  async setAmount(habit: Habit, date: LocalDate, value: number) {
    if (!Number.isFinite(value) || value < 0) throw new Error('An amount must be 0 or more.');
    await this.repository.updateEntry(habit.id, date, (current) => amountEntry(habit, date, value, current));
  }
}

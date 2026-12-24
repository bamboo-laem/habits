import { localDateOf } from '../domain/localDate';
import type { CopyReason, HabitRepository, SafetyCopies, Snapshot } from './ports';
import { withSafeIds } from './safeId';
import { makeCopy, makeCopyGently } from './safetyCopy';

/** Keeps copies on the device, and makes one before anything that replaces or deletes history. */
export class SafetyService {
  private dailyCopy: Promise<void> | undefined;

  constructor(
    private readonly repository: HabitRepository,
    private readonly copies: SafetyCopies,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** Newest first. */
  listCopies() {
    return this.copies.list();
  }

  /** The copy as a backup file, which can be saved elsewhere even when the habits cannot be opened. */
  copyText(id: number) {
    return this.copies.readText(id);
  }

  async copyNow(reason: CopyReason) {
    const copy = makeCopy(await this.repository.readAll(), reason, this.now());
    if (copy) await this.copies.save(copy);
  }

  /** Does nothing if there is already a copy from today, or one being made. */
  copyOnceADay() {
    return (this.dailyCopy ??= this.copyIfNoneToday().finally(() => { this.dailyCopy = undefined; }));
  }

  private async copyIfNoneToday() {
    const [newest] = await this.copies.list();
    if (newest && localDateOf(new Date(newest.madeAt)) === localDateOf(this.now())) return;
    const copy = await makeCopyGently(await this.repository.readAllGently(), 'daily', this.now());
    if (copy) await this.copies.save(copy);
  }

  /** Replaces everything. What was there is copied first, so this can be undone by restoring that copy. */
  async restore(snapshot: Snapshot) {
    await this.copyNow('restore');
    await this.repository.replaceAll(await withSafeIds(snapshot));
  }

  async restoreCopy(id: number) {
    // Read before the new copy is made, which may drop this one.
    const text = await this.copies.readText(id);
    const { readBackup } = await import('./backup');
    await this.restore(readBackup(text));
  }
}

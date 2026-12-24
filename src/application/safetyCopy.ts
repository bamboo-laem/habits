import { localDateOf, startOfWeek } from '../domain/localDate';
import type { CopyInfo, CopyReason, SafetyCopy } from './ports';
import { writeBackup, writeBackupGently, type Saved } from './writeBackup';

const NEWEST = 3;
const WEEKS = 3;

/** Null when there are no habits: an empty copy protects nothing and would push out a good one. */
export function makeCopy(saved: Saved, reason: CopyReason, now: Date, version?: number): SafetyCopy | null {
  return saved.habits.length === 0 ? null : { ...describe(saved, reason, now), text: writeBackup(saved, now, version) };
}

/** The same, without holding up the screen. */
export async function makeCopyGently(saved: Saved, reason: CopyReason, now: Date): Promise<SafetyCopy | null> {
  return saved.habits.length === 0 ? null : { ...describe(saved, reason, now), text: await writeBackupGently(saved, now) };
}

const describe = ({ habits, entries }: Saved, reason: CopyReason, now: Date) =>
  ({ madeAt: now.toISOString(), reason, habits: habits.length, entries: entries.length });

const weekOf = (copy: CopyInfo) => startOfWeek(localDateOf(new Date(copy.madeAt)), 1);

/**
 * Keeps the newest copies, the last one of each recent week, and the one with the most history. The last
 * rule is for a loss that goes unnoticed while new, almost empty copies are being made.
 */
export function copiesToDrop(newestFirst: CopyInfo[]): number[] {
  const lastOfWeek = newestFirst.filter((copy, i) => i === 0 || weekOf(copy) !== weekOf(newestFirst[i - 1]!));
  const most = Math.max(...newestFirst.map((copy) => copy.entries));
  const fullest = newestFirst.find((copy) => copy.entries === most);
  const kept = new Set([...newestFirst.slice(0, NEWEST), ...lastOfWeek.slice(0, WEEKS), fullest]);
  return newestFirst.filter((copy) => !kept.has(copy)).map((copy) => copy.id);
}

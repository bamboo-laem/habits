import type { Logs } from '../domain/habit';
import { daysBetween, localDateOf, type LocalDate } from '../domain/localDate';

const FIRST_AFTER_DAYS = 3;
const MAX_AGE_DAYS = 7;

/** Whether to ask for a backup that leaves the phone. `lastBackup` is the ISO time of the last one. */
export function isBackupDue(lastBackup: string | null, logs: Logs, today: LocalDate): boolean {
  const days = new Set([...logs.values()].flatMap((log) => [...log.keys()]));
  if (!lastBackup) return days.size >= FIRST_AFTER_DAYS;
  const last = localDateOf(new Date(lastBackup));
  return daysBetween(last, today) > MAX_AGE_DAYS && [...days].some((day) => day > last);
}

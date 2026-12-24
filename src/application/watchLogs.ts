import { isSameEntry, type Entry, type HabitLog, type Logs } from '../domain/habit';
import { addDays, type LocalDate } from '../domain/localDate';
import type { HabitRepository, Watch } from './ports';

function groupByHabit(entries: Entry[]): Map<string, Map<LocalDate, Entry>> {
  const logs = new Map<string, Map<LocalDate, Entry>>();
  for (const entry of entries) {
    const log = logs.get(entry.habitId) ?? new Map<LocalDate, Entry>();
    logs.set(entry.habitId, log.set(entry.date, entry));
  }
  return logs;
}

const isSameLog = (a: HabitLog, b: HabitLog) =>
  a.size === b.size && [...a].every(([date, entry]) => isSameEntry(entry, b.get(date)));

/**
 * Every habit's log from one day to another. The last day, mostly today, is watched apart from those before
 * it, so a check-in reads one day, not weeks. Habits it did not touch keep the same log object, so their rows need not redraw.
 */
export const watchLogs = (repository: HabitRepository, from: LocalDate, last: LocalDate): Watch<Logs> => (onData, onError) => {
  let earlier: Logs | undefined;
  let ofLast: Logs | undefined;
  /** What was last published, and the earlier days it was made from. */
  let made = new Map<string, { past: HabitLog | undefined; log: HabitLog }>();

  function make(id: string) {
    const past = earlier?.get(id);
    const entry = ofLast?.get(id)?.get(last);
    const before = made.get(id);
    if (before && before.past === past && isSameEntry(before.log.get(last), entry)) return before;
    const log = new Map(past);
    return { past, log: entry ? log.set(last, entry) : log };
  }

  function publish() {
    if (!earlier || !ofLast) return;
    made = new Map([...earlier.keys(), ...ofLast.keys()].map((id) => [id, make(id)]));
    onData(new Map([...made].map(([id, { log }]) => [id, log])));
  }

  const stops = [
    repository.watchBetween(from, addDays(last, -1))((entries) => {
      const before = earlier;
      earlier = new Map([...groupByHabit(entries)].map(([id, log]) => {
        const known = before?.get(id);
        return [id, known && isSameLog(known, log) ? known : log];
      }));
      publish();
    }, onError),
    repository.watchBetween(last, last)((entries) => {
      ofLast = groupByHabit(entries);
      publish();
    }, onError),
  ];
  return () => stops.forEach((stop) => stop());
};

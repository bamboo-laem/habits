import { ChevronDown } from 'lucide-react';
import { useState, type RefObject } from 'react';
import { EMPTY_LOG, isDone, type Habit, type Logs } from '../../domain/habit';
import type { LocalDate, WeekStart } from '../../domain/localDate';
import styles from './HabitList.module.css';
import { HabitRow } from './HabitRow';
import { rearrange } from './rearrange';
import { useSettling } from './useSettling';

/** Above this many habits, the finished ones fold away. */
const CROWDED = 8;

interface Props {
  /** The scroller around the list. */
  page: RefObject<HTMLElement | null>;
  due: Habit[];
  /** Logs that hold the day. */
  logs: Logs;
  /** Logs up to today, for how each habit is going now. */
  recent: Logs;
  day: LocalDate;
  today: LocalDate;
  weekStart: WeekStart;
  onAmount: (id: string) => void;
}

/** The habits of one day. Finished ones wait below the open ones. */
export function HabitList({ page, due, logs, recent, day, today, weekStart, onAmount }: Props) {
  const [unfolded, setUnfolded] = useState(false);
  const done = due.filter(({ id }) => isDone(logs.get(id)?.get(day))).map(({ id }) => id);
  // With every habit both done and in view there is nothing to tidy, and the light deserves the attention.
  const isTidy = done.length === due.length && due.length <= CROWDED;
  const settled = useSettling(page, done, isTidy);

  const open = due.filter(({ id }) => !settled.includes(id));
  const finished = settled.flatMap((id) => due.find((habit) => habit.id === id) ?? []);
  const folds = due.length > CROWDED && finished.length > 0;
  const row = (habit: Habit, group: string) => (
    <HabitRow key={habit.id} habit={habit} log={recent.get(habit.id) ?? EMPTY_LOG} entry={logs.get(habit.id)?.get(day)} day={day} today={today} weekStart={weekStart} group={group} onAmount={onAmount} />
  );

  return (
    <div className={styles.list}>
      {[
        ...open.map((habit) => row(habit, 'open')),
        folds && (
          <button key="fold" type="button" className={styles.fold} data-glide data-fold aria-expanded={unfolded}
            onClick={() => rearrange(page.current!, () => setUnfolded(!unfolded))}>
            {finished.length} done<ChevronDown size={14} aria-hidden />
          </button>
        ),
        ...(folds && !unfolded ? [] : finished.map((habit) => row(habit, 'finished'))),
      ]}
    </div>
  );
}

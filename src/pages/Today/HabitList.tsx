import { Check, ChevronDown } from 'lucide-react';
import { useState, type ReactNode, type RefObject } from 'react';
import { useCollapsed } from '../../app/useCollapsed';
import { sectionName } from '../../components/habitText';
import { byWave } from '../../components/light/lines';
import { EMPTY_LOG, isDone, isSkipped, type Habit, type Logs } from '../../domain/habit';
import type { LocalDate, WeekStart } from '../../domain/localDate';
import type { Section } from '../../domain/sections';
import styles from './HabitList.module.css';
import { HabitRow } from './HabitRow';
import { rearrange } from './rearrange';
import { useSettling } from './useSettling';

/** Above this many habits, the finished ones fold away. */
const CROWDED = 8;

interface Props {
  /** The scroller around the list. */
  page: RefObject<HTMLElement | null>;
  sections: Section[];
  /** Logs that hold the day. */
  logs: Logs;
  /** Logs up to today, for how each habit is going now. */
  recent: Logs;
  day: LocalDate;
  today: LocalDate;
  weekStart: WeekStart;
  onAmount: (id: string) => void;
}

/**
 * The habits of one day, under a heading for each category once there is one. Finished and skipped ones wait below
 * the open ones of their section or, in a crowd, all together at the end.
 */
export function HabitList({ page, sections, logs, recent, day, today, weekStart, onAmount }: Props) {
  const [unfolded, setUnfolded] = useState(false);
  const { collapsed, toggle } = useCollapsed();
  const parts = sections.map((section) => ({ ...section, habits: byWave([...section.due, ...section.skipped]) }));
  const habits = parts.flatMap((part) => part.habits);
  const entryOf = ({ id }: Habit) => logs.get(id)?.get(day);
  const finished = habits.filter((habit) => isDone(entryOf(habit)) || isSkipped(entryOf(habit))).map(({ id }) => id);
  const isCrowded = habits.length > CROWDED;
  // With every habit both done and in view there is nothing to tidy, and the light deserves the attention.
  const settled = useSettling(page, finished, finished.length === habits.length && !isCrowded);

  const settledOf = (some: Habit[]) => settled.flatMap((id) => some.find((habit) => habit.id === id) ?? []);
  const resting = isCrowded ? settledOf(habits) : [];
  const hasHeadings = sections.some(({ category }) => category);
  const row = (habit: Habit, group: string) => (
    <HabitRow key={habit.id} habit={habit} log={recent.get(habit.id) ?? EMPTY_LOG} entry={entryOf(habit)} day={day} today={today} weekStart={weekStart} group={group} onAmount={onAmount} />
  );

  return (
    <div className={styles.list}>
      {[
        ...parts.flatMap(({ habits: own, ...section }) => {
          const { key } = section;
          const open = own.filter(({ id }) => !settled.includes(id));
          const rows = [...open.map((habit) => row(habit, `${key} open`)), ...(isCrowded ? [] : settledOf(own).map((habit) => row(habit, `${key} finished`)))];
          if (!hasHeadings) return rows;
          const isFolded = collapsed.includes(key);
          return [
            <Heading key={`heading ${key}`} section={section} isFolded={isFolded}
              onToggle={rows.length === 0 ? null : () => rearrange(page.current!, () => toggle(key))} />,
            ...(isFolded ? [] : rows),
          ];
        }),
        resting.length > 0 && (
          <button key="fold" type="button" className={styles.fold} data-glide data-fold aria-expanded={unfolded}
            onClick={() => rearrange(page.current!, () => setUnfolded(!unfolded))}>
            {foldText(resting, entryOf)}<ChevronDown size={14} aria-hidden />
          </button>
        ),
        ...(unfolded ? resting.map((habit) => row(habit, 'finished')) : []),
      ]}
    </div>
  );
}

function foldText(resting: Habit[], entryOf: (habit: Habit) => Parameters<typeof isSkipped>[0]) {
  const skipped = resting.filter((habit) => isSkipped(entryOf(habit))).length;
  const done = resting.length - skipped;
  return [done > 0 && `${done} done`, skipped > 0 && `${skipped} skipped`].filter(Boolean).join(', ');
}

interface HeadingProps {
  section: Section;
  isFolded: boolean;
  /** Null when all of its habits already wait at the end. */
  onToggle: (() => void) | null;
}

function Heading({ section: { category, done, total }, isFolded, onToggle }: HeadingProps) {
  const name = sectionName(category);
  const label = total === 0 ? `${name}, skipped` : `${name}, ${done} of ${total} done`;
  const words = (icon: ReactNode) => (
    <span className={styles.words}>
      <span className={styles.title}>{name}</span><span className={styles.count}>{total === 0 ? 'Skipped' : `${done}/${total}`}</span>{icon}
    </span>
  );
  return (
    <h2 className={styles.heading} data-glide>
      {onToggle
        ? <button type="button" aria-label={label} aria-expanded={!isFolded} onClick={onToggle}>{words(<ChevronDown size={14} aria-hidden />)}</button>
        : <span role="img" aria-label={label}>{words(total > 0 && <Check size={14} aria-hidden />)}</span>}
    </h2>
  );
}

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Fragment, useCallback, useDeferredValue, useMemo, useState } from 'react';
import { useApp, useCategories, useHabits } from '../../app/AppContext';
import { useLogsBetween } from '../../app/LogsContext';
import { usePlaces } from '../../app/usePlaces';
import { useSettings } from '../../app/useSettings';
import { useToday } from '../../app/useToday';
import { useWatch } from '../../app/useWatch';
import type { TodayState } from '../../components/dayState';
import { sectionName, weekdayName } from '../../components/habitText';
import { byWave } from '../../components/light/lines';
import { PageHeader } from '../../components/PageHeader';
import { useSheets } from '../../components/Sheets';
import { habitsOn } from '../../domain/due';
import { isDone, progress, type Habit, type Logs } from '../../domain/habit';
import { addDays, eachDay, formatDate, formatDates, localDate, weekdayOf, type LocalDate, type WeekStart } from '../../domain/localDate';
import { groupByCategory } from '../../domain/sections';
import { MARKS, MarkRow, type Column, type Mark } from './MarkRow';
import styles from './ProgressPage.module.css';

/** Dates in large text need the width of two. */
const DAYS = { small: 14, medium: 14, large: 7 };
const LONG_AGO = localDate('1000-01-01');

/** Two weeks at a time, or one in large text, with a column for each day and a row for each habit. */
export function ProgressPage() {
  const all = useHabits();
  const today = useToday();
  const { weekStart, textSize } = useSettings();
  const { openHabit } = useSheets();
  const { toToday } = usePlaces();
  const [pagesBack, setPagesBack] = useState(0);

  const days = DAYS[textSize];
  const period = days === 7 ? 'One week' : 'Two weeks';
  const to = addDays(today, -pagesBack * days);
  const from = addDays(to, 1 - days);
  const columns = useMemo(() => eachDay(from, to).map((day, i): Column => ({
    day, className: `${i > 0 && weekdayOf(day) === weekStart ? styles.week : ''} ${day === today ? styles.today : ''}`,
  })), [from, to, today, weekStart]);
  // Deferred, so that a tap on Today does not wait for this screen behind it.
  const logs = useDeferredValue(useLogsBetween(from, to));
  const habits = useMemo(() => byWave((all ?? []).filter((habit) => !habit.archived)), [all]);
  const hasOlder = useHasDaysBefore(from, habits);
  const categories = useCategories();
  const sections = useMemo(() => groupByCategory({ date: to, due: habits, skipped: [] }, categories ?? [], new Map()), [to, habits, categories]);
  const marks = useMemo(() => logs && marksOf(habits, logs, columns, weekStart), [habits, logs, columns, weekStart]);
  const openDay = useCallback((day: LocalDate) =>
    toToday(day === today ? null : ({ day } satisfies TodayState)), [toToday, today]);

  return (
    <main className={`page ${styles.progress} ${days === 7 ? styles.oneWeek : ''}`} aria-label="Progress">
      <div className={styles.top}>
        <PageHeader title={formatDates(from, to, { day: 'numeric', month: 'short' })}>
          {(hasOlder || pagesBack > 0) && (
            <>
              <button type="button" className={styles.step} aria-label={`${period} back`} disabled={!hasOlder}
                onClick={() => setPagesBack(pagesBack + 1)}><ChevronLeft size={20} aria-hidden /></button>
              <button type="button" className={styles.step} aria-label={`${period} forward`} disabled={pagesBack === 0}
                onClick={() => setPagesBack(pagesBack - 1)}><ChevronRight size={20} aria-hidden /></button>
            </>
          )}
        </PageHeader>
        <ul className={styles.key} aria-label="What the marks mean">
          {Object.entries(MARKS).map(([mark, text]) => <li key={mark}><i className={`${styles.mark} ${styles[mark]}`} />{text}</li>)}
        </ul>
        <div className={styles.line}>
          <h2>Habits</h2>
          <div className={styles.dates}>
            {columns.map(({ day, className }) => (
              <button key={day} type="button" className={className} aria-label={`Open ${formatDate(day, { weekday: 'long', day: 'numeric', month: 'long' })}`}
                onClick={() => openDay(day)}>
                <span>{weekdayName(weekdayOf(day), 'narrow')}</span><span>{Number(day.slice(8))}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
      {sections.map(({ key, category, due }) => (
        <Fragment key={key}>
          {sections.some((section) => section.category) && <h2 className={styles.group}>{sectionName(category)}</h2>}
          {due.map((habit) => (
            <MarkRow key={habit.id} habit={habit} columns={columns} marks={marks?.get(habit.id)} onOpenHabit={openHabit} onOpenDay={openDay} />
          ))}
        </Fragment>
      ))}
    </main>
  );
}

/** Whether these habits have anything to show before a day. That can be from before a habit was added, too. */
function useHasDaysBefore(day: LocalDate, habits: Habit[]): boolean {
  const { repository } = useApp();
  const isOlder = habits.some(({ createdOn }) => createdOn < day);
  // Looked up only for habits that are all newer, so there is little to find.
  const entries = useWatch(useMemo(() => (isOlder ? null : repository.watchBetween(LONG_AGO, addDays(day, -1))), [repository, isOlder, day]));
  return isOlder || !!entries?.some(({ habitId }) => habits.some(({ id }) => id === habitId));
}

function marksOf(habits: Habit[], logs: Logs, columns: Column[], weekStart: WeekStart): Map<string, Mark[]> {
  const marks = new Map(habits.map(({ id }) => [id, columns.map((): Mark => 'off')]));
  columns.forEach(({ day }, i) => {
    const { due, skipped } = habitsOn(habits, logs, day, weekStart);
    for (const { id } of skipped) marks.get(id)![i] = 'skipped';
    for (const { id } of due) {
      const entry = logs.get(id)?.get(day);
      marks.get(id)![i] = isDone(entry) ? 'done' : progress(entry) > 0 ? 'part' : 'missed';
    }
  });
  return marks;
}

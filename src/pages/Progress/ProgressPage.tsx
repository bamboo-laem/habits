import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Fragment, useCallback, useDeferredValue, useMemo, useState } from 'react';
import { settingsStore, type TextSize } from '../../data/settingsStore';
import { useApp, useCategories, useHabits } from '../../app/AppContext';
import { useLogsBetween } from '../../app/LogsContext';
import { usePlaces } from '../../app/usePlaces';
import { useSettings } from '../../app/useSettings';
import { useToday } from '../../app/useToday';
import { useWatch } from '../../app/useWatch';
import type { TodayState } from '../../components/dayState';
import { YearMonths } from '../../components/habit/YearGrid';
import { sectionName, weekdayName } from '../../components/habitText';
import { byWave } from '../../components/light/lines';
import { PageHeader } from '../../components/PageHeader';
import { Segmented } from '../../components/Segmented';
import { useSheets } from '../../components/Sheets';
import { habitsOn } from '../../domain/due';
import { EMPTY_LOG, isDone, progress, type Habit, type Logs } from '../../domain/habit';
import { addDays, eachDay, formatDate, formatDates, localDate, weekdayOf, type LocalDate, type WeekStart } from '../../domain/localDate';
import { rangeOf, type Period, type Range } from '../../domain/period';
import { groupByCategory } from '../../domain/sections';
import { MARKS, MarkRow, type Column, type Mark } from './MarkRow';
import styles from './ProgressPage.module.css';
import { YearRow } from './YearRow';

const VIEWS: Record<Period, { label: string; step: string }> = {
  week: { label: 'Week', step: 'One week' },
  twoWeeks: { label: '2 weeks', step: 'Two weeks' },
  month: { label: 'Month', step: 'One month' },
  year: { label: 'Year', step: 'One year' },
};
/** Dates in large text need the width of two. */
const LARGE_TEXT_VIEWS: Period[] = ['week', 'month', 'year'];
const LONG_AGO = localDate('1000-01-01');

/** A week, two, a month or a year at a time, with a row for each habit. */
export function ProgressPage() {
  const all = useHabits();
  const today = useToday();
  const { weekStart, textSize, period: chosen } = useSettings();
  const { openHabit } = useSheets();
  const { toToday } = usePlaces();
  const [pagesBack, setPagesBack] = useState(0);

  const views = textSize === 'large' ? LARGE_TEXT_VIEWS : (Object.keys(VIEWS) as Period[]);
  const period = views.includes(chosen) ? chosen : 'week';
  const { step } = VIEWS[period];
  const range = useMemo(() => rangeOf(period, today, pagesBack), [period, today, pagesBack]);
  const { from, to } = range;
  const isYear = period === 'year';
  const hasDates = period === 'week' || period === 'twoWeeks';
  const columns = useMemo(() => (isYear ? [] : eachDay(from, to)).map((day, i): Column => ({
    day, className: hasDates ? `${i > 0 && weekdayOf(day) === weekStart ? styles.newWeek : ''} ${day === today ? styles.today : ''}` : '',
  })), [from, to, isYear, hasDates, today, weekStart]);
  // Deferred, so that a tap on Today does not wait for this screen behind it.
  const logs = useDeferredValue(useLogsBetween(from, to));
  const habits = useMemo(() => byWave((all ?? []).filter((habit) => !habit.archived)), [all]);
  const hasOlder = useHasDaysBefore(from, habits);
  const categories = useCategories();
  const sections = useMemo(() => groupByCategory({ date: to, due: habits, skipped: [] }, categories ?? [], new Map()), [to, habits, categories]);
  const marks = useMemo(() => logs && !isYear && marksOf(habits, logs, columns, today, weekStart), [habits, logs, isYear, columns, today, weekStart]);
  const openDay = useCallback((day: LocalDate) =>
    toToday(day === today ? null : ({ day } satisfies TodayState)), [toToday, today]);

  return (
    <main className={`page headed ${styles.progress} ${styles[period] ?? ''}`} aria-label="Progress">
      <div className={styles.top}>
        <PageHeader title={titleOf(period, range, textSize)}>
          {(hasOlder || pagesBack > 0) && (
            <>
              <button type="button" className={styles.step} aria-label={`${step} back`} disabled={!hasOlder}
                onClick={() => setPagesBack(pagesBack + 1)}><ChevronLeft size={20} aria-hidden /></button>
              <button type="button" className={styles.step} aria-label={`${step} forward`} disabled={pagesBack === 0}
                onClick={() => setPagesBack(pagesBack - 1)}><ChevronRight size={20} aria-hidden /></button>
            </>
          )}
        </PageHeader>
        <Segmented<Period> label="Show" value={period} options={views.map((value) => ({ value, label: VIEWS[value].label }))}
          onChange={(next) => { setPagesBack(0); settingsStore.set({ period: next }); }} />
        {isYear ? <div className={styles.months}><YearMonths from={from} to={to} weekStart={weekStart} /></div> : <>
          <ul className={styles.key} aria-label="What the marks mean">
            {Object.entries(MARKS).map(([mark, text]) => <li key={mark}><i className={`${styles.mark} ${styles[mark]}`} />{text}</li>)}
          </ul>
          <div className={styles.line}>
            <h2>Habits</h2>
            {hasDates ? <div className={styles.dates}>
            {columns.map(({ day, className }) => (
              <button key={day} type="button" className={className} aria-label={`Open ${formatDate(day, { weekday: 'long', day: 'numeric', month: 'long' })}`}
                onClick={() => openDay(day)}>
                <span>{weekdayName(weekdayOf(day), 'narrow')}</span><span>{Number(day.slice(8))}</span>
              </button>
            ))}
            </div> : <div className={styles.numbers} aria-hidden>{columns.map(({ day }, i) => <span key={day}>{i % 7 === 0 && i + 1}</span>)}</div>}
            {period !== 'twoWeeks' && <span className={styles.total} />}
          </div>
        </>}
      </div>
      <div className="below">
        {sections.map(({ key, category, due }) => (
          <Fragment key={key}>
            {sections.some((section) => section.category) && <h2 className={styles.group}>{sectionName(category)}</h2>}
            {due.map((habit) => isYear
              ? <YearRow key={habit.id} habit={habit} log={logs ? logs.get(habit.id) ?? EMPTY_LOG : null} range={range} weekStart={weekStart} onOpenHabit={openHabit} />
              : <MarkRow key={habit.id} habit={habit} columns={columns} marks={marks ? marks.get(habit.id) : undefined} period={period} onOpenHabit={openHabit} onOpenDay={openDay} />)}
          </Fragment>
        ))}
      </div>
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

function titleOf(period: Period, { from, to }: Range, textSize: TextSize) {
  if (period === 'year') return from.slice(0, 4);
  if (period === 'month') return formatDate(from, { month: textSize === 'large' ? 'short' : 'long', year: 'numeric' });
  return formatDates(from, to, { day: 'numeric', month: 'short' });
}

/** Days still to come are not due yet. */
function marksOf(habits: Habit[], logs: Logs, columns: Column[], today: LocalDate, weekStart: WeekStart): Map<string, Mark[]> {
  const marks = new Map(habits.map(({ id }) => [id, columns.map((): Mark => 'off')]));
  columns.forEach(({ day }, i) => {
    if (day > today) return;
    const { due, skipped } = habitsOn(habits, logs, day, weekStart);
    for (const { id } of skipped) marks.get(id)![i] = 'skipped';
    for (const { id } of due) {
      const entry = logs.get(id)?.get(day);
      marks.get(id)![i] = isDone(entry) ? 'done' : progress(entry) > 0 ? 'part' : 'missed';
    }
  });
  return marks;
}

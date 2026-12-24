import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { useCategories, useHabits } from '../../app/AppContext';
import { useLogsBetween, useRecentLogs } from '../../app/LogsContext';
import { usePalette } from '../../app/usePalette';
import { useSettings } from '../../app/useSettings';
import { useToday } from '../../app/useToday';
import { AmountSheet } from '../../components/AmountSheet';
import type { TodayState } from '../../components/dayState';
import { Light } from '../../components/light/Light';
import { byWave } from '../../components/light/lines';
import { PageHeader } from '../../components/PageHeader';
import { waveColor } from '../../components/waveColor';
import { habitsOn } from '../../domain/due';
import { isDone, progress } from '../../domain/habit';
import { addDays, eachDay, formatDate, type LocalDate } from '../../domain/localDate';
import { groupByCategory } from '../../domain/sections';
import { DayStrip } from './DayStrip';
import { HabitList } from './HabitList';
import { Notice } from './Notice';
import styles from './TodayPage.module.css';

export function TodayPage() {
  const all = useHabits();
  const categories = useCategories();
  const recent = useRecentLogs();
  const today = useToday();
  const { weekStart } = useSettings();
  const palette = usePalette();
  const state = useLocation().state as TodayState | null;
  const [amountOf, setAmountOf] = useState<string | null>(null);
  const page = useRef<HTMLElement>(null);
  const habits = useMemo(() => byWave((all ?? []).filter((habit) => !habit.archived)), [all]);

  const day = state?.day ?? today;
  const strip = stripFor(day, today);
  const logs = useLogsBetween(strip[0]!, strip.at(-1)!);
  const isLoaded = !!logs && !!recent && !!categories;
  const isShown = isLoaded && habits.some(({ id }) => id === state?.added);
  useEffect(() => {
    if (isShown) page.current!.querySelector(`[data-id="${state!.added!}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [isShown, state]);

  const openAmount = useCallback((id: string) => setAmountOf(id), []);
  if (!isLoaded) return null;

  const shown = habitsOn(habits, logs, day, weekStart);
  const { due } = shown;
  const dueIds = new Set(due.map(({ id }) => id));
  const entryOf = (id: string) => logs.get(id)?.get(day);
  const left = due.filter(({ id }) => !isDone(entryOf(id))).length;
  const counting = habits.find(({ id }) => id === amountOf);

  return (
    <main ref={page} className={`page ${styles.today}`}>
      <div className={styles.top}>
        <Light className={styles.light} scene={`${day} ${due.length}`} full={due.length > 0 && left === 0}
          lines={habits.map(({ id, wave }) => ({ id, wave, share: progress(entryOf(id)), off: !dueIds.has(id) }))} />
        <PageHeader title={dayName(day, today)}>
          <p className="muted" role="status">{due.length === 0 ? 'Nothing to do' : left === 0 ? 'All done' : `${left} to go`}</p>
        </PageHeader>
        <DayStrip days={strip} habits={habits} logs={logs} day={day} today={today} weekStart={weekStart} />
      </div>
      <div>
        {habits.length === 0 && <p className={styles.none}>All your habits are archived. Add a new one, or restore one in Settings.</p>}
        <Notice logs={recent} />
        <HabitList key={day} page={page} sections={groupByCategory(shown, categories, logs)} logs={logs} recent={recent} day={day} today={today} weekStart={weekStart} onAmount={openAmount} />
      </div>
      {counting && (
        <AmountSheet habit={counting} date={day} entry={entryOf(counting.id)} light={waveColor(palette, counting.wave)} onClose={() => setAmountOf(null)} />
      )}
    </main>
  );
}

/** The last week, or the week around a day before that. */
function stripFor(day: LocalDate, today: LocalDate) {
  const last = day < addDays(today, -6) ? addDays(day, 3) : today;
  return eachDay(addDays(last, -6), last);
}

function dayName(day: LocalDate, today: LocalDate) {
  if (day === today) return 'Today';
  return day === addDays(today, -1) ? 'Yesterday' : formatDate(day, { weekday: 'long', day: 'numeric', month: 'short' });
}

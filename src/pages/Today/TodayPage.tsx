import { CalendarDays } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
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
import { useDaySound } from '../../components/sound/useDaySound';
import { waveColor } from '../../components/waveColor';
import { habitsOn } from '../../domain/due';
import { isDone, progress, type Logs } from '../../domain/habit';
import { addDays, formatDate, type LocalDate } from '../../domain/localDate';
import { groupByCategory } from '../../domain/sections';
import { ChooseDaySheet } from './ChooseDaySheet';
import { DayStrip, earliestDay } from './DayStrip';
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
  const page = useRef<HTMLDivElement>(null);
  const habits = useMemo(() => byWave((all ?? []).filter((habit) => !habit.archived)), [all]);

  const navigate = useNavigate();
  const [choosing, setChoosing] = useState(false);
  const pick = useCallback((chosen: LocalDate) =>
    void navigate('/', { replace: true, state: chosen === today ? null : ({ day: chosen } satisfies TodayState) }), [navigate, today]);

  const chosen = state?.day ?? today;
  const found = useLogsBetween(chosen, chosen);
  // While an older day loads, the one before it stays, so the screen never goes empty in between.
  const [last, setLast] = useState<{ day: LocalDate; logs: Logs }>();
  if (found && (last?.logs !== found || last.day !== chosen)) setLast({ day: chosen, logs: found });
  const { day, logs } = found ? { day: chosen, logs: found } : (last ?? { day: chosen, logs: undefined });
  const isLoaded = !!logs && !!recent && !!categories;
  const isShown = isLoaded && habits.some(({ id }) => id === state?.added);
  useEffect(() => {
    if (isShown) page.current!.querySelector(`[data-id="${state!.added!}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [isShown, state]);

  const openAmount = useCallback((id: string) => setAmountOf(id), []);
  const entryOf = (id: string) => logs?.get(id)?.get(day);
  const shown = isLoaded ? habitsOn(habits, logs, day, weekStart) : null;
  const due = shown?.due ?? [];
  useDaySound(day, new Map(due.map(({ id }) => [id, isDone(entryOf(id))])));
  if (!isLoaded || !shown) return null;

  const dueIds = new Set(due.map(({ id }) => id));
  const left = due.filter(({ id }) => !isDone(entryOf(id))).length;
  const counting = habits.find(({ id }) => id === amountOf);

  return (
    <main className={`page headed ${styles.today}`}>
      <div className={styles.top}>
        <Light className={styles.light} scene={`${day} ${due.length}`} full={due.length > 0 && left === 0}
          lines={habits.map(({ id, wave }) => ({ id, wave, share: progress(entryOf(id)), off: !dueIds.has(id) }))} />
        <PageHeader title={<button type="button" className={styles.title} onClick={() => setChoosing(true)}>{dayName(day, today)}<CalendarDays size={16} aria-hidden /></button>}>
          {day !== today && <button type="button" className={styles.back} onClick={() => pick(today)}>Today</button>}
          <p className="muted" role="status">{due.length === 0 ? 'Nothing to do' : left === 0 ? 'All done' : `${left} to go`}</p>
        </PageHeader>
        <DayStrip habits={habits} day={chosen} today={today} weekStart={weekStart} onPick={pick} />
      </div>
      <div ref={page} className="below">
        {habits.length === 0 && <p className={styles.none}>All your habits are archived. Add a new one, or restore one in Settings.</p>}
        {habits.length > 0 && habits.every(({ createdOn }) => createdOn > day) && due.length === 0 && (
          <p className={styles.none}>Your habits start later. To fill in this day, open a habit on Today and tap the day in its calendar.</p>
        )}
        <Notice logs={recent} />
        <HabitList key={day} page={page} sections={groupByCategory(shown, categories, logs)} logs={logs} recent={recent} day={day} today={today} weekStart={weekStart} onAmount={openAmount} />
      </div>
      {choosing && (
        <ChooseDaySheet habits={habits} day={day} today={today} earliest={earliestDay(today)} weekStart={weekStart} onPick={pick} onClose={() => setChoosing(false)} />
      )}
      {counting && (
        <AmountSheet habit={counting} date={day} entry={entryOf(counting.id)} light={waveColor(palette, counting.wave)} onClose={() => setAmountOf(null)} />
      )}
    </main>
  );
}

function dayName(day: LocalDate, today: LocalDate) {
  if (day === today) return 'Today';
  if (day === addDays(today, -1)) return 'Yesterday';
  const isThisYear = day.slice(0, 4) === today.slice(0, 4);
  return formatDate(day, { weekday: 'short', day: 'numeric', month: 'short', ...(isThisYear ? {} : { year: 'numeric' }) });
}

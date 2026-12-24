import { Archive, ArchiveRestore, Pencil, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../app/AppContext';
import { useFullLog } from '../../app/useHabitLog';
import { useSettings } from '../../app/useSettings';
import { useToday } from '../../app/useToday';
import type { Habit } from '../../domain/habit';
import type { LocalDate } from '../../domain/localDate';
import { habitStats, weekdayCounts, type HabitStats } from '../../domain/stats';
import { doneInLast30 } from '../../domain/status';
import { AmountSheet } from '../AmountSheet';
import { Failed } from '../Failed';
import { formatNumber, plural, scheduleText } from '../habitText';
import { Sheet, useCloseSheet } from '../Sheet';
import { useToast } from '../Toast';
import { waveColor, waveStyle } from '../waveColor';
import { AmountChart } from './AmountChart';
import { EditHabitSheet } from './EditHabitSheet';
import styles from './HabitSheet.module.css';
import { MonthCalendar } from './MonthCalendar';
import { WeekdayBars } from './WeekdayBars';
import { YearGrid } from './YearGrid';

/** One habit: how it is going, its history, and everything that can be changed about it. */
export function HabitSheet({ habit, onClose }: { habit: Habit; onClose: () => void }) {
  return <Sheet title={habit.name} onClose={onClose}><History habit={habit} /></Sheet>;
}

function History({ habit }: { habit: Habit }) {
  const { service, run } = useApp();
  const { weekStart } = useSettings();
  const today = useToday();
  const log = useFullLog(habit.id);
  const [day, setDay] = useState<LocalDate | null>(null);
  const [failed, setFailed] = useState(false);
  const summary = useMemo(() => log && {
    stats: habitStats(habit, log, today, weekStart),
    weekdays: weekdayCounts(habit, log, today, weekStart),
    last30: doneInLast30(log, today),
  }, [habit, log, today, weekStart]);
  const isAmount = habit.kind === 'amount';

  return (
    <div style={waveStyle(habit.wave)}>
      <p className={`muted ${styles.lead}`}>{scheduleText(habit)}{isAmount && `, ${formatNumber(habit.target)} ${habit.unit} a day`}</p>
      {log && summary && (
        <>
          <dl className={styles.stats}>
            {numbers(habit, summary.stats, summary.last30).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
          <YearGrid log={log} today={today} weekStart={weekStart} />
          <section className={styles.section}>
            <MonthCalendar habit={habit} log={log} today={today} weekStart={weekStart}
              onPick={async (date) => (isAmount ? setDay(date) : setFailed(!(await run(service.toggle(habit, date)))))} />
            {failed && <Failed />}
          </section>
          {isAmount && (
            <section className={styles.section}>
              <h2>Last 30 days</h2>
              <AmountChart habit={habit} log={log} today={today} />
            </section>
          )}
          {summary.weekdays.some(({ of }) => of > 0) && (
            <section className={styles.section}>
              <h2>By weekday</h2>
              <WeekdayBars counts={summary.weekdays} />
            </section>
          )}
        </>
      )}
      <Actions habit={habit} />
      {day && <AmountSheet habit={habit} date={day} entry={log?.get(day)} light={waveColor(habit.wave)} onClose={() => setDay(null)} />}
    </div>
  );
}

function numbers(habit: Habit, stats: HabitStats, last30: number): [label: string, value: string][] {
  return [
    ['Streak', plural(stats.streak, stats.period)],
    ['Best streak', plural(stats.bestStreak, stats.period)],
    ['Last 30 days', plural(last30, 'day')],
    ['Success', stats.keptRate === null ? 'Too early' : `${Math.round(stats.keptRate * 100)}%`],
    ['In total', plural(stats.completions, 'day')],
    habit.kind === 'amount' ? ['Counted', `${formatNumber(stats.totalAmount)} ${habit.unit}`] : ['Tracked for', plural(stats.daysSinceStart, 'day')],
  ];
}

function Actions({ habit }: { habit: Habit }) {
  const { service, run } = useApp();
  const toast = useToast();
  const close = useCloseSheet();
  const [editing, setEditing] = useState(false);
  const [failed, setFailed] = useState(false);
  const { archived } = habit;

  async function change(work: Promise<unknown>, done: string, undo: () => Promise<unknown>) {
    const saved = await run(work);
    setFailed(!saved);
    if (!saved) return;
    close();
    toast(done, () => void run(undo()));
  }
  const setArchived = (value: boolean) => service.setArchived(habit, value);

  function remove() {
    const removing = service.delete(habit);
    void change(removing, `${habit.name} deleted`, async () => service.undoDelete(await removing));
  }

  return (
    <>
      <div className={styles.actions}>
        <button type="button" className="button" onClick={() => setEditing(true)}><Pencil size={16} aria-hidden />Edit</button>
        <button type="button" className="button"
          onClick={() => void change(setArchived(!archived), archived ? `${habit.name} is back` : `${habit.name} archived`, () => setArchived(archived))}>
          {archived ? <><ArchiveRestore size={16} aria-hidden />Restore</> : <><Archive size={16} aria-hidden />Archive</>}
        </button>
        <button type="button" className="button danger" onClick={remove}><Trash2 size={16} aria-hidden />Delete</button>
      </div>
      {failed && <Failed />}
      {editing && <EditHabitSheet habit={habit} onClose={() => setEditing(false)} />}
    </>
  );
}

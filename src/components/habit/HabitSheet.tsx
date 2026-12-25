import { Archive, ArchiveRestore, Pencil, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../app/AppContext';
import { useRecentLogs } from '../../app/LogsContext';
import { useFullLog } from '../../app/useHabitLog';
import { usePalette } from '../../app/usePalette';
import { useSettings } from '../../app/useSettings';
import { useToday } from '../../app/useToday';
import type { DayBefore } from '../../application/habitService';
import { EMPTY_LOG, isDone, isDue, isSkipped, type Habit, type HabitLog } from '../../domain/habit';
import { addDays, formatDate, startOfWeek, type LocalDate } from '../../domain/localDate';
import { habitStats, weekdayCounts, type HabitStats } from '../../domain/stats';
import { doneInLast30 } from '../../domain/status';
import { AmountSheet } from '../AmountSheet';
import { ConfirmSheet } from '../ConfirmSheet';
import { Failed } from '../Failed';
import { formatNumber, plural, scheduleText } from '../habitText';
import { Segmented } from '../Segmented';
import { Sheet, useCloseSheet } from '../Sheet';
import { useToast } from '../Toast';
import { waveColor, waveStyle } from '../waveColor';
import { AmountChart } from './AmountChart';
import { EditHabitSheet } from './EditHabitSheet';
import styles from './HabitSheet.module.css';
import { MonthCalendar } from './MonthCalendar';
import { WeekdayBars } from './WeekdayBars';
import { YearGrid, YearMonths } from './YearGrid';

/** One habit: how it is going, its history, and everything that can be changed about it. */
export function HabitSheet({ habit, day, onClose }: { habit: Habit; day: LocalDate | undefined; onClose: () => void }) {
  return <Sheet title={habit.name} onClose={onClose}><History habit={habit} shownDay={day} /></Sheet>;
}

function History({ habit, shownDay }: { habit: Habit; shownDay: LocalDate | undefined }) {
  const { service, run } = useApp();
  const { weekStart } = useSettings();
  const palette = usePalette();
  const today = useToday();
  const log = useFullLog(habit, today);
  const recent = useRecentLogs();
  const day = shownDay ?? today;
  // The recent weeks are already there, so the skip button does not have to wait for the whole history.
  const dayLog = log ?? (recent && day > addDays(today, -28) ? recent.get(habit.id) ?? EMPTY_LOG : undefined);
  const [amountDay, setAmountDay] = useState<LocalDate | null>(null);
  const [skipping, setSkipping] = useState(false);
  const [lastSkip, setLastSkip] = useState<DayBefore | null>(null);
  const [failed, setFailed] = useState(false);
  const summary = useMemo(() => log && {
    stats: habitStats(habit, log, today, weekStart),
    weekdays: weekdayCounts(habit, log, today, weekStart),
    last30: doneInLast30(log, today),
  }, [habit, log, today, weekStart]);
  const isAmount = habit.kind === 'amount';
  const year = { from: addDays(startOfWeek(today, weekStart), -52 * 7), to: today, weekStart };

  async function pick(date: LocalDate) {
    setLastSkip(null);
    if (!skipping && isAmount) return setAmountDay(date);
    const change = skipping ? service.setSkipped(habit, date, !isSkipped(log?.get(date))) : service.toggle(habit, date);
    const saved = await run(change);
    setFailed(!saved);
    if (saved && skipping) setLastSkip(await change);
  }
  async function undoSkip(before: DayBefore) {
    const saved = await run(service.undoDay(before));
    setFailed(!saved);
    if (saved) setLastSkip(null);
  }

  return (
    <div style={waveStyle(palette, habit.wave)}>
      <div className={styles.lead}>
        <p className="muted">
          {scheduleText(habit)}{isAmount && `, ${formatNumber(habit.target)} ${habit.unit} a day`}
          {habit.cue && <><br />{habit.cue}</>}
        </p>
        {dayLog && <SkipDay habit={habit} log={dayLog} day={day} today={today} />}
      </div>
      {log && summary && (
        <>
          <dl className={styles.stats}>
            {numbers(habit, summary.stats, summary.last30).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
          <div>
            <YearMonths {...year} />
            <YearGrid log={log} {...year} label="in the past year" />
          </div>
          <section className={styles.section}>
            <MonthCalendar habit={habit} log={log} today={today} weekStart={weekStart} skipping={skipping} onPick={(date) => void pick(date)} />
            <div className={styles.mode}>
              <span className="muted">A tap marks a day</span>
              <Segmented label="A tap marks a day" value={skipping ? 'skip' : 'log'} onChange={(mode) => setSkipping(mode === 'skip')}
                options={[{ value: 'log', label: isAmount ? 'Amount' : habit.avoid ? 'Slipped' : 'Done' }, { value: 'skip', label: 'Skipped' }]} />
            </div>
            <div role="status" className={styles.message}>
              {lastSkip && (
                <p className={`muted ${styles.undo}`}>
                  {formatDate(lastSkip.date, { day: 'numeric', month: 'long' })} {isSkipped(lastSkip.entry) ? 'is no longer skipped' : 'skipped'}
                  <button type="button" onClick={() => void undoSkip(lastSkip)}>Undo</button>
                </p>
              )}
            </div>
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
      <Actions habit={habit} loggedDays={habit.avoid ? undefined : log && [...log.values()].filter((entry) => !isSkipped(entry)).length} />
      {amountDay && <AmountSheet habit={habit} date={amountDay} entry={log?.get(amountDay)} light={waveColor(palette, habit.wave)} onClose={() => setAmountDay(null)} />}
    </div>
  );
}

/** Skips the day that the screen behind the sheet shows, or takes the skip back. */
function SkipDay({ habit, log, day, today }: { habit: Habit; log: HabitLog; day: LocalDate; today: LocalDate }) {
  const { service, run } = useApp();
  const toast = useToast();
  const close = useCloseSheet();
  const entry = log.get(day);
  const skipped = isSkipped(entry);
  if (habit.archived || (isDone(entry) && !habit.avoid) || !(skipped || isDue(habit, day))) return null;

  async function change() {
    const changing = service.setSkipped(habit, day, !skipped);
    if (!(await run(changing))) return;
    const before = await changing;
    close();
    toast(skipped ? `${habit.name} is no longer skipped` : `${habit.name} skipped`, () => void run(service.undoDay(before)));
  }
  const name = day === today ? 'today' : day === addDays(today, -1) ? 'yesterday' : formatDate(day, { day: 'numeric', month: 'short' });
  return <button type="button" className={`button ${styles.skip}`} onClick={() => void change()}>{skipped ? "Don't skip" : 'Skip'} {name}</button>;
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

/** `loggedDays` is undefined while the history loads, and for something to avoid, which nobody logs. */
function Actions({ habit, loggedDays }: { habit: Habit; loggedDays: number | undefined }) {
  const { service, run } = useApp();
  const toast = useToast();
  const close = useCloseSheet();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const { archived } = habit;

  async function change(work: Promise<unknown>, done: string, undo: () => Promise<unknown>) {
    setBusy(true);
    const saved = await run(work);
    setBusy(false);
    if (saved) {
      close();
      toast(done, () => void run(undo()));
    }
    return saved;
  }
  const archive = (value: boolean) =>
    change(service.setArchived(habit, value), value ? `${habit.name} archived` : `${habit.name} is back`, () => service.setArchived(habit, archived));

  function remove() {
    const removing = service.delete(habit);
    return change(removing, `${habit.name} deleted`, async () => service.undoDelete(await removing));
  }

  return (
    <>
      <div className={styles.actions}>
        <button type="button" className="button" disabled={busy} onClick={() => setEditing(true)}><Pencil size={16} aria-hidden />Edit</button>
        <button type="button" className="button" disabled={busy}
          onClick={() => void archive(!archived).then((saved) => setFailed(!saved))}>
          {archived ? <><ArchiveRestore size={16} aria-hidden />Restore</> : <><Archive size={16} aria-hidden />Archive</>}
        </button>
        <button type="button" className="button danger" disabled={busy} onClick={() => setDeleting(true)}><Trash2 size={16} aria-hidden />Delete</button>
      </div>
      {failed && <Failed />}
      {editing && <EditHabitSheet habit={habit} onClose={() => setEditing(false)} />}
      {deleting && (
        <ConfirmSheet title={`Delete ${habit.name}?`} action="Delete" danger onConfirm={remove} onClose={() => setDeleting(false)}
          instead={archived ? undefined : { action: 'Archive instead', onConfirm: () => archive(true) }}>
          This deletes the habit and {loggedDays ? `its ${plural(loggedDays, 'logged day')}` : 'its history'}.
          {!archived && ' To stop for now and keep its history, archive it instead.'}
        </ConfirmSheet>
      )}
    </>
  );
}

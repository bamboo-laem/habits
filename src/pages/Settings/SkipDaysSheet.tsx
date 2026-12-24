import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useApp } from '../../app/AppContext';
import { useToday } from '../../app/useToday';
import type { SkippedDays } from '../../application/habitService';
import { CheckList } from '../../components/CheckList';
import { Failed } from '../../components/Failed';
import { Field } from '../../components/Field';
import { FieldGroup } from '../../components/FieldGroup';
import { plural } from '../../components/habitText';
import { Segmented } from '../../components/Segmented';
import { Sheet, useCloseSheet } from '../../components/Sheet';
import { useToast } from '../../components/Toast';
import type { Habit } from '../../domain/habit';
import { localDate } from '../../domain/localDate';
import { daysOffProblem } from '../../domain/timeOff';
import styles from './SkipDaysSheet.module.css';

export const SkipDaysSheet = ({ habits, onClose }: { habits: Habit[]; onClose: () => void }) =>
  <Sheet title="Skip several days" onClose={onClose}><SkipDays habits={habits} /></Sheet>;

function SkipDays({ habits }: { habits: Habit[] }) {
  const { service, run } = useApp();
  const toast = useToast();
  const close = useCloseSheet();
  const today = useToday();
  const form = useRef<HTMLFormElement>(null);
  const [which, setWhich] = useState<'all' | 'some'>('all');
  const [picked, setPicked] = useState<string[]>([]);
  const [from, setFrom] = useState<string>(today);
  const [to, setTo] = useState<string>(today);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const problem = submitted ? daysOffProblem(from, to) : null;
  const chosen = which === 'all' ? habits : habits.filter(({ id }) => picked.includes(id));
  const isNone = chosen.length === 0;

  async function save(action: 'skipDays' | 'unskipDays') {
    if (busy || isNone) return;
    if (daysOffProblem(from, to)) {
      flushSync(() => setSubmitted(true)); // the error must be on screen before focus moves to it
      form.current!.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    setBusy(true);
    const saving: Promise<SkippedDays> = service[action](chosen, localDate(from), localDate(to));
    const saved = await run(saving);
    setBusy(false);
    setFailed(!saved);
    if (!saved) return;
    const days = await saving;
    // One day of two habits is one day to the user.
    const count = plural(new Set(days.skips.map(({ date }) => date)).size, 'day');
    close();
    if (days.skips.length === 0) toast(action === 'skipDays' ? 'There was nothing to skip on these days' : 'There were no skips on these days');
    else if (action === 'skipDays') toast(`${count} skipped`, () => void run(service.undoSkipDays(days)));
    else toast(`${count} no longer skipped`, () => void run(service.undoUnskipDays(days)));
  }

  return (
    <form ref={form} className="pinned-form" noValidate onSubmit={(e) => { e.preventDefault(); void save('skipDays'); }}>
      <div className={styles.dates}>
        <FieldGroup title="Which days?" columns={2}>
          <Field label="First day" type="date" value={from} error={problem?.field === 'first' ? problem.text : undefined}
            onChange={(value) => { setFrom(value); if (to < value) setTo(value); }} />
          <Field label="Last day" type="date" value={to} error={problem?.field === 'last' ? problem.text : undefined} onChange={setTo} />
        </FieldGroup>
      </div>
      {habits.length > 1 && (
        <div className={styles.habits}>
          <FieldGroup title="Which habits?">
            <Segmented label="Which habits?" value={which} onChange={setWhich} options={[{ value: 'all', label: `All ${habits.length}` }, { value: 'some', label: 'Choose' }]} />
            {which === 'some' && <CheckList habits={habits} checked={picked} onChange={setPicked} />}
          </FieldGroup>
        </div>
      )}
      <p className={styles.text}>Skipped days do not count as missed. What you already logged on them stays, and you can still log a skipped day.</p>
      <button type="button" className={styles.back} disabled={busy || isNone} onClick={() => void save('unskipDays')}>Take back the skips on these days</button>
      <div className="pinned">
        {failed && <Failed />}
        <button className="button primary" disabled={busy || isNone}>{isNone ? 'Choose a habit' : `Skip ${plural(chosen.length, 'habit')}`}</button>
      </div>
    </form>
  );
}

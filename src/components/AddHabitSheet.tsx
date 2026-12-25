import { ChevronDown } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { avoidName } from '../domain/avoid';
import { validateDraft, type HabitDraft, type Schedule } from '../domain/habit';
import styles from './AddHabitSheet.module.css';
import { CategoryField, useCategoryChoice } from './CategoryField';
import { CueField } from './CueField';
import { Failed } from './Failed';
import { Field } from './Field';
import groupStyles from './FieldGroup.module.css';
import { FrequencyField } from './FrequencyField';
import { HabitIcon } from './HabitIcon';
import { parseNumber } from './parseNumber';
import { Sheet, useCloseSheet } from './Sheet';
import { Tick } from './Tick';

const DEFAULT_ICON = 'line';

interface Props {
  /** Ready-made habits that fill in the form with one tap. */
  ideas: HabitDraft[];
  /** Resolves to whether the habit was saved. The sheet closes only if it was. */
  onAdd: (draft: HabitDraft) => Promise<boolean>;
  onClose: () => void;
}

export function AddHabitSheet({ ideas, onAdd, onClose }: Props) {
  return <Sheet title="New habit" onClose={onClose}><AddHabitForm ideas={ideas} onAdd={onAdd} /></Sheet>;
}

interface Fields {
  name: string;
  avoiding: boolean;
  schedule: Schedule;
  counting: boolean;
  target: string;
  unit: string;
  cue: string;
}

/** Leaves out the wave, so that the service picks a free place in the spectrum. */
function toDraft({ name, avoiding, schedule, counting, target, unit, cue }: Fields, ideas: HabitDraft[]): HabitDraft {
  const check = { kind: 'check', unit: '', target: 1, step: 1, display: 'grid' } as const;
  if (avoiding) return { ...check, name: avoidName(name), icon: 'avoid', schedule: { type: 'daily' }, avoid: true };
  const idea = ideas.find((one) => one.name === name.trim());
  const shared = { name, schedule, cue, icon: idea?.icon ?? DEFAULT_ICON };
  if (!counting) return { ...shared, ...check };
  const goal = parseNumber(target);
  // About eight taps reach the goal.
  return { ...shared, kind: 'amount', unit, target: goal, step: Math.max(1, Math.round(goal / 8)), display: 'bars' };
}

function AddHabitForm({ ideas, onAdd }: Omit<Props, 'onClose'>) {
  const close = useCloseSheet();
  const form = useRef<HTMLFormElement>(null);
  const amountId = useId();
  const moreId = useId();
  const category = useCategoryChoice(null);
  const [showMore, setShowMore] = useState(false);
  const [fields, setFields] = useState<Fields>({ name: '', avoiding: false, schedule: { type: 'daily' }, counting: false, target: '', unit: '', cue: '' });
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const set = (change: Partial<Fields>) => setFields({ ...fields, ...change });
  const draft = toDraft(fields, ideas);
  const { avoiding } = fields;
  const errors = submitted ? validateDraft(draft) : {};

  function pick(idea: HabitDraft) {
    const counting = idea.kind === 'amount';
    set({ name: idea.name, schedule: idea.schedule, counting, target: counting ? String(idea.target) : '', unit: idea.unit });
  }

  async function submit() {
    if (busy) return;
    if (category.error || Object.keys(validateDraft(draft)).length > 0) {
      flushSync(() => {
        setSubmitted(true);
        if (category.error) setShowMore(true);
      }); // the errors must be on screen before focus moves to the first
      form.current!.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid="true"]')?.focus();
      return;
    }
    setBusy(true);
    const categoryId = await category.save();
    const saved = categoryId !== undefined && (await onAdd({ ...draft, categoryId }));
    setBusy(false);
    setFailed(!saved);
    if (saved) close();
  }

  return (
    <form ref={form} className="pinned-form" noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <Field label={avoiding ? 'What do you want to avoid?' : 'What do you want to do?'} value={fields.name} error={errors.name} maxLength={40} autoCapitalize="sentences"
        onChange={(name) => set({ name })} />
      <Tick label="Something to avoid" checked={avoiding} onChange={(chosen) => set({ avoiding: chosen })} />
      {avoiding && (
        <p className={`muted ${styles.note}`}>
          {draft.name ? <>Shows as “{draft.name}”. </> : null}Each day counts as kept. Tap it on Today only if you slipped.
        </p>
      )}
      {!avoiding && ideas.length > 0 && (
        <div className={styles.ideas} role="group" aria-label="Ideas">
          {ideas.map((idea) => (
            <button key={idea.name} type="button" aria-pressed={idea.name === fields.name.trim()} onClick={() => pick(idea)}>
              <HabitIcon name={idea.icon} size={16} />{idea.name}
            </button>
          ))}
        </div>
      )}
      <div className={styles.often} hidden={avoiding}>
        <FrequencyField schedule={fields.schedule} error={errors.schedule} onChange={(schedule) => set({ schedule })} />
      </div>
      <button type="button" hidden={avoiding} className={`${groupStyles.title} ${styles.disclose}`} aria-expanded={fields.counting} aria-controls={amountId}
        onClick={() => set({ counting: !fields.counting })}>
        Count an amount<ChevronDown size={18} aria-hidden />
      </button>
      <div id={amountId} className={`${groupStyles.fields} ${styles.pair}`} hidden={avoiding || !fields.counting}>
        <Field label="Goal for a day" value={fields.target} error={errors.target} placeholder="20" inputMode="decimal" maxLength={12}
          onChange={(target) => set({ target })} />
        <Field label="Of what?" value={fields.unit} error={errors.unit} placeholder="pages" autoCapitalize="none" maxLength={12}
          onChange={(unit) => set({ unit })} />
      </div>
      <button type="button" className={`${groupStyles.title} ${styles.disclose} ${styles.next}`} aria-expanded={showMore} aria-controls={moreId} onClick={() => setShowMore(!showMore)}>
        {avoiding ? 'Category' : 'Cue and category'}<ChevronDown size={18} aria-hidden />
      </button>
      <div id={moreId} className={groupStyles.fields} hidden={!showMore}>
        {!avoiding && <CueField value={fields.cue} error={errors.cue} onChange={(cue) => set({ cue })} />}
        <CategoryField choice={category} showError={submitted} />
      </div>
      <div className="pinned">
        {failed && <Failed />}
        <button className="button primary" disabled={busy}>Add habit</button>
      </div>
    </form>
  );
}

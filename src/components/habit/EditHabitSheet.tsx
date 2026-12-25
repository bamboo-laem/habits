import { useId, useState } from 'react';
import { useApp, useHabits } from '../../app/AppContext';
import { useToday } from '../../app/useToday';
import { validateDraft, type Habit, type HabitDraft } from '../../domain/habit';
import { CategoryField, useCategoryChoice } from '../CategoryField';
import { CueField } from '../CueField';
import { Failed } from '../Failed';
import { Field } from '../Field';
import { FieldGroup } from '../FieldGroup';
import { FrequencyField } from '../FrequencyField';
import { HabitIcon } from '../HabitIcon';
import { HABIT_ICONS } from '../habitIcons';
import { parseNumber } from '../parseNumber';
import { Sheet, useCloseSheet } from '../Sheet';
import styles from './EditHabitSheet.module.css';
import { WaveField } from './WaveField';

export function EditHabitSheet({ habit, onClose }: { habit: Habit; onClose: () => void }) {
  return <Sheet title="Edit habit" onClose={onClose}><EditForm habit={habit} /></Sheet>;
}

function EditForm({ habit: current }: { habit: Habit }) {
  // As it was on opening. Something may arrive from another device meanwhile, and saving must not take that back.
  const [habit] = useState(current);
  const { service, run } = useApp();
  const today = useToday();
  const others = (useHabits() ?? []).filter(({ id, archived }) => id !== habit.id && !archived);
  const close = useCloseSheet();
  const category = useCategoryChoice(habit.categoryId);
  const iconsId = useId();
  const [draft, setDraft] = useState({ name: habit.name, icon: habit.icon, wave: habit.wave, schedule: habit.schedule, unit: habit.unit, cue: habit.cue });
  // Kept as typed, so "1." is not rewritten while the user is still typing 1.5.
  const [target, setTarget] = useState(String(habit.target));
  const [step, setStep] = useState(String(habit.step));
  const [choosingIcon, setChoosingIcon] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const { kind, display, schedule, avoid } = habit;
  const result: HabitDraft = { ...draft, kind, display, ...(avoid && { avoid }), target: parseNumber(target), step: parseNumber(step) };
  const errors = submitted ? validateDraft(result) : {};
  const set = (change: Partial<typeof draft>) => setDraft({ ...draft, ...change });

  async function save() {
    setSubmitted(true);
    if (busy || category.error || Object.keys(validateDraft(result)).length > 0) return;
    setBusy(true);
    const categoryId = await category.save();
    const saved = categoryId !== undefined && (await run(service.edit(habit, { ...result, categoryId }, today)));
    setBusy(false);
    setFailed(!saved);
    if (saved) close();
  }

  return (
    <form className={`pinned-form ${styles.form}`} noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <div className={styles.main}>
        <Field label="Name" value={draft.name} error={errors.name} maxLength={40} autoCapitalize="sentences" onChange={(name) => set({ name })} />
        <button type="button" className={styles.icon} aria-label="Change the icon" aria-expanded={choosingIcon} aria-controls={iconsId}
          onClick={() => setChoosingIcon(!choosingIcon)}>
          <HabitIcon name={draft.icon} size={20} />
        </button>
      </div>
      <div id={iconsId} className={styles.icons} role="group" aria-label="Icon" hidden={!choosingIcon}>
        {Object.keys(HABIT_ICONS).map((icon) => (
          <button key={icon} type="button" aria-label={icon} aria-pressed={draft.icon === icon} onClick={() => set({ icon })}>
            <HabitIcon name={icon} size={18} />
          </button>
        ))}
      </div>
      <WaveField wave={draft.wave} others={others} onChange={(wave) => set({ wave })} />
      {kind === 'amount' && (
        <FieldGroup title="Amount" columns={3}>
          <Field label="Goal" value={target} error={errors.target} inputMode="decimal" maxLength={12} onChange={setTarget} />
          <Field label="Of what?" value={draft.unit} error={errors.unit} autoCapitalize="none" maxLength={12} onChange={(unit) => set({ unit })} />
          <Field label="+ adds" value={step} error={errors.step} inputMode="decimal" maxLength={12} onChange={setStep} />
        </FieldGroup>
      )}
      {!avoid && (
        <div>
          <FrequencyField schedule={draft.schedule} error={errors.schedule} onChange={(next) => set({ schedule: next })} />
          {draft.schedule !== schedule && <p className={`muted ${styles.note}`}>This starts today. Earlier days keep the old rule.</p>}
        </div>
      )}
      <FieldGroup title={avoid ? 'Category' : 'Cue and category'}>
        {!avoid && <CueField value={draft.cue} error={errors.cue} onChange={(cue) => set({ cue })} />}
        <CategoryField choice={category} showError={submitted} />
      </FieldGroup>
      <div className="pinned">
        {failed && <Failed />}
        <button className="button primary" disabled={busy}>Save</button>
      </div>
    </form>
  );
}

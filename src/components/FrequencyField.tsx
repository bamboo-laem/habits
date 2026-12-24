import { Minus, Plus } from 'lucide-react';
import { useId } from 'react';
import { useSettings } from '../app/useSettings';
import type { Schedule } from '../domain/habit';
import { weekdaysFrom, type Weekday } from '../domain/localDate';
import fieldStyles from './Field.module.css';
import styles from './FrequencyField.module.css';
import { scheduleText, weekdayName } from './habitText';
import { Segmented } from './Segmented';

interface Props {
  schedule: Schedule;
  error: string | undefined;
  onChange: (schedule: Schedule) => void;
}

const STARTING_SCHEDULE: Record<Schedule['type'], Schedule> = {
  daily: { type: 'daily' },
  weekly: { type: 'weekly', times: 3 },
  weekdays: { type: 'weekdays', days: [1, 2, 3, 4, 5] },
};

/** How often a habit is due: every day, a number of times a week, or on chosen weekdays. */
export function FrequencyField({ schedule, error, onChange }: Props) {
  const { weekStart } = useSettings();
  const errorId = useId();
  const setTimes = (times: number) => onChange({ type: 'weekly', times: Math.min(6, Math.max(1, times)) });

  return (
    <div>
      <p className={fieldStyles.label} aria-hidden>How often?</p>
      <Segmented<Schedule['type']> label="How often?" value={schedule.type} onChange={(type) => onChange(STARTING_SCHEDULE[type])}
        options={[{ value: 'daily', label: 'Every day' }, { value: 'weekly', label: 'Per week' }, { value: 'weekdays', label: 'Set days' }]} />
      <div className={styles.detail}>
        {schedule.type === 'weekly' && (
          <div className={styles.times}>
            <output>{scheduleText({ schedule })}</output>
            <button type="button" aria-label="Fewer times" onClick={() => setTimes(schedule.times - 1)}><Minus size={18} aria-hidden /></button>
            <button type="button" aria-label="More times" onClick={() => setTimes(schedule.times + 1)}><Plus size={18} aria-hidden /></button>
          </div>
        )}
        {schedule.type === 'weekdays' && (
          <div className={styles.days} role="group" aria-label="Days" aria-describedby={error && errorId}>
            {weekdaysFrom(weekStart).map((day) => (
              <button key={day} type="button" aria-label={weekdayName(day, 'long')} aria-pressed={schedule.days.includes(day)} data-invalid={!!error}
                onClick={() => onChange({ type: 'weekdays', days: toggled(schedule.days, day) })}>{weekdayName(day, 'narrow')}</button>
            ))}
          </div>
        )}
      </div>
      {error && <p id={errorId} className={fieldStyles.error}>{error}</p>}
    </div>
  );
}

const toggled = (days: Weekday[], day: Weekday) => (days.includes(day) ? days.filter((d) => d !== day) : [...days, day]);

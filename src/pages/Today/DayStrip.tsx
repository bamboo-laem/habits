import { memo, type CSSProperties } from 'react';
import { useNavigate } from 'react-router';
import { usePalette } from '../../app/usePalette';
import type { TodayState } from '../../components/dayState';
import { place } from '../../components/light/lines';
import { sunlight } from '../../components/light/pictures';
import { waveColor } from '../../components/waveColor';
import { dueHabits } from '../../domain/due';
import { isDone, progress, type Habit, type Logs } from '../../domain/habit';
import { formatDate, type LocalDate, type WeekStart } from '../../domain/localDate';
import styles from './DayStrip.module.css';

/** The most lines that a small picture can show clearly. */
const BANDS = 12;

interface Props {
  days: LocalDate[];
  habits: Habit[];
  logs: Logs;
  day: LocalDate;
  today: LocalDate;
  weekStart: WeekStart;
}

/** Days to choose from, each a small print of its own spectrum. */
export function DayStrip({ days, habits, logs, day, today, weekStart }: Props) {
  const navigate = useNavigate();

  return (
    <div className={styles.strip} role="group" aria-label="Choose a day">
      {days.map((date) => {
        const due = dueHabits(habits, logs, date, weekStart);
        const done = due.filter(({ id }) => isDone(logs.get(id)?.get(date))).length;
        const lines = due.map(({ id, wave }) => ({ wave, share: progress(logs.get(id)?.get(date)) }));
        const state: TodayState | null = date === today ? null : { day: date };
        return (
          <button key={date} type="button" aria-pressed={date === day} onClick={() => void navigate('/', { replace: true, state })}
            aria-label={`${formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}, ${done} of ${due.length} done`}>
            <span>{date === today ? 'Today' : formatDate(date, { weekday: 'short' })}</span>
            <DayPicture lines={lines.length > BANDS ? banded(lines) : lines} full={done > 0 && done === due.length} />
          </button>
        );
      })}
    </div>
  );
}

interface Line {
  wave: number;
  share: number;
}

interface PictureProps {
  lines: Line[];
  full: boolean;
}

/** Averages a crowd of habits into bands, so that the picture stays readable. */
const banded = (lines: Line[]) => Array.from({ length: BANDS }, (_, i): Line => {
  const band = lines.filter(({ wave }) => Math.min(BANDS - 1, Math.floor(wave * BANDS)) === i);
  return { wave: (i + 0.5) / BANDS, share: band.reduce((sum, { share }) => sum + share, 0) / (band.length || 1) };
});

const isSamePicture = (a: PictureProps, b: PictureProps) =>
  a.full === b.full && a.lines.length === b.lines.length && a.lines.every(({ wave, share }, i) => wave === b.lines[i]!.wave && share === b.lines[i]!.share);

const DayPicture = memo(function DayPicture({ lines, full }: PictureProps) {
  const palette = usePalette();
  return (
    <span className={`${styles.picture} ${full ? styles.full : ''}`} style={full ? { backgroundImage: sunlight(palette) } : undefined}>
      {lines.map(({ wave, share }) => (
        <i key={wave} style={{ '--wave': waveColor(palette, wave), '--share': share, left: `${place(wave) * 100}%` } as CSSProperties} />
      ))}
    </span>
  );
}, isSamePicture);

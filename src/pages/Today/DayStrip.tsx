import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { useLogsBetween } from '../../app/LogsContext';
import { usePalette } from '../../app/usePalette';
import { place } from '../../components/light/lines';
import { sunlight } from '../../components/light/pictures';
import { waveColor } from '../../components/waveColor';
import { dueHabits } from '../../domain/due';
import { isDone, progress, type Habit, type Logs } from '../../domain/habit';
import { addDays, daysBetween, eachDay, formatDate, type LocalDate, type WeekStart } from '../../domain/localDate';
import styles from './DayStrip.module.css';

/** The most lines that a small picture can show clearly. */
const BANDS = 12;
const NO_LOGS: Logs = new Map();

/** How far back the strip and the calendar go: about twenty years. */
const WEEKS = 1044;
/** Weeks kept ready on each side of the one that shows. */
const AROUND = 1;
/** No scroll event for this long means that the strip has come to rest. Older iPhones do not announce it. */
const REST_MS = 90;

export const earliestDay = (today: LocalDate) => addDays(today, 1 - 7 * WEEKS);
const weeksBack = (day: LocalDate, today: LocalDate) => Math.floor(daysBetween(day, today) / 7);

interface Props {
  habits: Habit[];
  day: LocalDate;
  today: LocalDate;
  weekStart: WeekStart;
  onPick: (day: LocalDate) => void;
}

/** Days to choose from, each a small print of its own spectrum. A swipe goes a week back and keeps the weekday. */
export function DayStrip({ habits, day, today, weekStart, onPick }: Props) {
  const strip = useRef<HTMLDivElement>(null);
  const shown = weeksBack(day, today);
  /** The week in view while the strip moves, before its day is chosen. */
  const [passing, setPassing] = useState(shown);
  const rest = useRef<number>(undefined);

  // Goes to a day that was chosen elsewhere. After a swipe the strip is already there.
  useLayoutEffect(() => {
    const element = strip.current!;
    const align = () => {
      if (weekInView(element) !== shown) element.scrollLeft = (WEEKS - 1 - shown) * element.clientWidth;
    };
    align();
    let width = element.clientWidth;
    const observer = new ResizeObserver(() => {
      // It also reports once at the start. Moving the strip then would stop a swipe that has just begun.
      if (element.clientWidth === width) return;
      width = element.clientWidth;
      element.scrollLeft = (WEEKS - 1 - shown) * width;
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [shown]);
  useEffect(() => () => clearTimeout(rest.current), []);

  function follow() {
    const inView = weekInView(strip.current!);
    if (inView !== passing) setPassing(inView);
    clearTimeout(rest.current);
    rest.current = window.setTimeout(() => {
      const back = weekInView(strip.current!);
      if (back !== shown) onPick(addDays(day, 7 * (shown - back)));
    }, REST_MS);
  }

  const weeks = [...new Set([shown, passing].flatMap((week) => [week - AROUND, week, week + AROUND]))]
    .filter((week) => week >= 0 && week < WEEKS);
  return (
    <div ref={strip} className={styles.strip} role="group" aria-label="Choose a day" onScroll={follow}>
      <div className={styles.weeks} style={{ width: `${WEEKS * 100}%` }}>
        {weeks.map((week) => (
          <div key={week} className={styles.week} inert={week !== shown} aria-hidden={week !== shown}
            style={{ width: `${100 / WEEKS}%`, left: `${(100 * (WEEKS - 1 - week)) / WEEKS}%` }}>
            <Week last={addDays(today, -7 * week)} habits={habits} day={day} today={today} weekStart={weekStart} onPick={onPick} />
          </div>
        ))}
      </div>
    </div>
  );
}

const weekInView = (strip: HTMLElement) => WEEKS - 1 - Math.round(strip.scrollLeft / strip.clientWidth);

/** Seven days up to `last`. */
function Week({ last, habits, day, today, weekStart, onPick }: Props & { last: LocalDate }) {
  const days = eachDay(addDays(last, -6), last);
  const logs = useLogsBetween(days[0]!, last) ?? NO_LOGS;

  return days.map((date) => {
    const due = dueHabits(habits, logs, date, weekStart);
    const done = due.filter(({ id }) => isDone(logs.get(id)?.get(date))).length;
    const lines = due.map(({ id, wave }) => ({ wave, share: progress(logs.get(id)?.get(date)) }));
    return (
      <button key={date} type="button" aria-pressed={date === day} onClick={() => onPick(date)}
        aria-label={`${formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}, ${done} of ${due.length} done`}>
        <span>{date === today ? 'Today' : formatDate(date, { weekday: 'short' })}{last !== today && ` ${Number(date.slice(8))}`}</span>
        <DayPicture lines={lines.length > BANDS ? banded(lines) : lines} full={done > 0 && done === due.length} />
      </button>
    );
  });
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

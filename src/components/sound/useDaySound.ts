import { useEffect, useRef } from 'react';
import { soundOf, type DayDone } from './daySound';
import { playFinale, playTick, playUntick } from './player';

/** Changes that come from another phone are silent, because nobody here has just tapped. */
const wasTapped = () => (navigator as { userActivation?: { isActive: boolean } }).userActivation?.isActive ?? true;

/** Plays what the user does to a day. Going to another day is not a change. */
export function useDaySound(day: string, done: DayDone) {
  const last = useRef({ day, done });
  useEffect(() => {
    const before = last.current;
    last.current = { day, done };
    const sound = before.day === day && wasTapped() ? soundOf(before.done, done) : null;
    if (sound?.play === 'tick') playTick(sound.step);
    if (sound?.play === 'untick') playUntick();
    if (sound?.play === 'finale') playFinale();
  });
}

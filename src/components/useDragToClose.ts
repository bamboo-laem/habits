import { useRef, type PointerEvent, type RefObject } from 'react';
import { GENTLE, SHEET_OUT_MS } from './motion';
import { prefersCalm } from './prefersCalm';

const CLOSE_DISTANCE = 100;
/** Pixels per millisecond. */
const FLICK_SPEED = 0.5;
/** Shorter movements are a shaky tap, however fast. */
const FLICK_DISTANCE = 16;
/** Speed is measured over the last moments only, so pausing before letting go is not a flick. */
const RECENT_MS = 80;

interface Drag {
  /** Where the finger would be if the panel were fully open. */
  origin: number;
  points: { y: number; time: number }[];
}

/** Pointer handlers for the part of a panel that drags it down. */
export function useDragToClose(panel: RefObject<HTMLElement | null>, close: () => void) {
  const drag = useRef<Drag | null>(null);

  function follow(e: PointerEvent) {
    const { origin, points } = drag.current!;
    points.push({ y: e.clientY, time: e.timeStamp });
    const offset = e.clientY - origin;
    panel.current!.style.setProperty('transform', `translateY(${offset > 0 ? offset : offset / 6}px)`);
  }

  function settle() {
    const element = panel.current!;
    const from = element.style.transform;
    element.style.removeProperty('transform');
    element.animate([{ transform: from }, { transform: 'none' }], { duration: prefersCalm() ? 0 : SHEET_OUT_MS, easing: GENTLE });
  }

  return {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      if (drag.current || e.button !== 0 || (e.target as Element).closest('button')) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      // The panel may be caught while it is still sliding in.
      const element = panel.current!;
      const offset = new DOMMatrix(getComputedStyle(element).transform).m42;
      element.getAnimations().forEach((animation) => animation.cancel());
      drag.current = { origin: e.clientY - offset, points: [] };
      follow(e);
    },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      if (drag.current) follow(e);
    },
    onPointerUp(e: PointerEvent<HTMLElement>) {
      if (!drag.current) return;
      const { origin, points } = drag.current;
      drag.current = null;
      const start = points.find((point) => e.timeStamp - point.time <= RECENT_MS);
      const speed = start ? (e.clientY - start.y) / Math.max(1, e.timeStamp - start.time) : 0;
      const offset = e.clientY - origin;
      const flickedUp = speed < -FLICK_SPEED;
      if ((offset > CLOSE_DISTANCE && !flickedUp) || (offset > FLICK_DISTANCE && speed > FLICK_SPEED)) close();
      else settle();
    },
    onPointerCancel() {
      if (!drag.current) return;
      drag.current = null;
      settle();
    },
  };
}

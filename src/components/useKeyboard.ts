import { useLayoutEffect, type RefObject } from 'react';
import { prefersCalm } from './prefersCalm';

const TEXT_FIELD = 'input:not([type="range"], [type="file"], [type="checkbox"], [type="radio"])';
/** A finger that moved further was scrolling. */
const TAP_DISTANCE = 10;

/** Longer than any phone takes to scroll the last part of a sheet. */
const SCROLL_MS = 400;

/** What stays free above a short sheet that the keyboard pushed up. */
const FREE_ABOVE = 40;

/**
 * Lets a sheet scroll what the keyboard covers into view. The sheet itself stays where it is: anything that moved
 * along with the keyboard would be early or late, and show a gap between the two.
 * The iPhone keyboard covers the page without resizing it, so CSS alone cannot tell.
 */
export function useKeyboard(layer: RefObject<HTMLElement | null>, panel: RefObject<HTMLElement | null>, body: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const element = layer.current!;
    const sheet = panel.current!;
    const scroller = body.current!;
    const isShort = 'short' in sheet.dataset;
    const behavior = () => (prefersCalm() ? 'instant' : 'smooth');
    let covered = 0;
    let giveBack = 0;
    let scrolling = 0;

    // Stays in view if Safari pushes the page up. A page that is zoomed in moves for another reason.
    const follow = () => element.style.setProperty('top', viewport.scale > 1.01 ? '' : `${viewport.offsetTop}px`);
    const makeRoom = () => scroller.style.setProperty('--keyboard', `${covered}px`);
    /** Moves a short sheet as one finished picture. Only on a very low screen does the rest have to scroll. */
    const lift = () => {
      scroller.style.setProperty('--keyboard', '0px');
      const up = Math.min(covered, Math.max(0, sheet.offsetTop - FREE_ABOVE));
      sheet.style.setProperty('--lift', `${up}px`);
      scroller.style.setProperty('--keyboard', `${covered - up}px`);
    };

    const resize = () => {
      follow();
      const now = viewport.scale > 1.01 ? 0 : Math.max(0, Math.round(element.offsetHeight - viewport.height));
      const less = covered - now;
      covered = now;
      if (isShort) return lift();
      clearTimeout(giveBack);
      if (less > 0) {
        // Taking the room away at once would make the content jump, so it scrolls out of there first.
        const end = scroller.scrollHeight - scroller.clientHeight - less;
        if (scroller.scrollTop <= end) return makeRoom();
        scroller.scrollTo({ top: Math.max(0, end), behavior: behavior() });
        giveBack = window.setTimeout(makeRoom, SCROLL_MS);
        return;
      }
      makeRoom();
      // A frame later, because a field that was just tapped may still be lifted out of its place.
      cancelAnimationFrame(scrolling);
      scrolling = requestAnimationFrame(() => {
        const field = document.activeElement;
        if (field?.matches(TEXT_FIELD) && scroller.contains(field)) field.scrollIntoView({ block: 'nearest', behavior: behavior() });
      });
    };
    resize();
    viewport.addEventListener('resize', resize);
    viewport.addEventListener('scroll', follow);
    const stopHolding = holdPageStill(element);
    return () => {
      clearTimeout(giveBack);
      cancelAnimationFrame(scrolling);
      viewport.removeEventListener('resize', resize);
      viewport.removeEventListener('scroll', follow);
      stopHolding();
    };
  }, [layer, panel, body]);
}

/**
 * Safari pushes the whole page up when a field near the bottom gets focus. It does not for a field that is
 * at the top at that moment, so the field is moved there for one frame. The sheet then scrolls it into view by itself.
 */
function holdPageStill(element: HTMLElement) {
  let start: Touch | undefined;
  const lift = (field: HTMLElement) => {
    field.style.transform = 'translateY(-2000px)';
    requestAnimationFrame(() => { field.style.transform = ''; });
  };
  const onTouchStart = (e: TouchEvent) => { start = e.touches.length === 1 ? e.touches[0] : undefined; };
  const onTouchEnd = (e: TouchEvent) => {
    const field = e.target as HTMLElement;
    const end = e.changedTouches[0];
    if (!start || !end || !field.matches(TEXT_FIELD) || field === document.activeElement) return;
    if (Math.hypot(end.clientX - start.clientX, end.clientY - start.clientY) > TAP_DISTANCE) return;
    // Focused here instead of by the browser, because the field has to be moved before that.
    e.preventDefault();
    lift(field);
    field.focus({ preventScroll: true });
  };
  // For the ways to a field that are not a tap on it, such as its label.
  const onFocusIn = (e: FocusEvent) => {
    const field = e.target as HTMLElement;
    if (field.matches(TEXT_FIELD) && !field.style.transform) lift(field);
  };
  element.addEventListener('touchstart', onTouchStart, { passive: true });
  element.addEventListener('touchend', onTouchEnd);
  element.addEventListener('focusin', onFocusIn);
  return () => {
    element.removeEventListener('touchstart', onTouchStart);
    element.removeEventListener('touchend', onTouchEnd);
    element.removeEventListener('focusin', onFocusIn);
  };
}

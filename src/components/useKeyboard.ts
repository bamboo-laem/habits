import { useLayoutEffect, type RefObject } from 'react';
import { GENTLE } from './motion';
import { prefersCalm } from './prefersCalm';

const TEXT_FIELD = 'input:not([type="range"], [type="file"], [type="checkbox"], [type="radio"])';
/** A finger that moved further was scrolling. */
const TAP_DISTANCE = 10;

/**
 * Keeps a full-screen layer in the part of the screen that the keyboard leaves free, and slides its panel there.
 * The iPhone keyboard covers the page without resizing it, so CSS alone cannot tell.
 */
export function useKeyboard(layer: RefObject<HTMLElement | null>, panel: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const element = layer.current!;

    const fit = () => {
      // While the user pinches to zoom, the visible part is smaller for another reason.
      const zoomed = viewport.scale > 1.01;
      element.style.setProperty('top', zoomed ? '' : `${viewport.offsetTop}px`);
      element.style.setProperty('height', zoomed ? '' : `${viewport.height}px`);
    };
    const resize = () => {
      const before = panel.current!.getBoundingClientRect().bottom;
      const height = element.offsetHeight;
      fit();
      if (element.offsetHeight !== height) slideFrom(panel.current!, before);
      const field = document.activeElement;
      if (field?.matches(TEXT_FIELD) && element.contains(field)) field.scrollIntoView({ block: 'nearest' });
    };
    fit();
    viewport.addEventListener('resize', resize);
    viewport.addEventListener('scroll', fit);
    const stopHolding = holdPageStill(element);
    return () => {
      viewport.removeEventListener('resize', resize);
      viewport.removeEventListener('scroll', fit);
      stopHolding();
    };
  }, [layer, panel]);
}

function slideFrom(panel: HTMLElement, bottom: number) {
  if (prefersCalm() || panel.inert) return;
  panel.getAnimations().forEach((animation) => animation.cancel());
  const offset = bottom - panel.getBoundingClientRect().bottom;
  // Going down, the panel starts above the bottom of the screen, and the page must not show below it.
  panel.style.setProperty('--fill', `${Math.max(0, -offset)}px`);
  panel.animate([{ transform: `translateY(${offset}px)` }, { transform: 'none' }], { duration: 460, easing: GENTLE });
}

/**
 * Safari pushes the whole page up when a field near the bottom gets focus. It does not for a field that is
 * at the top at that moment, so the field is moved there for one frame. The sheet then makes room by itself.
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

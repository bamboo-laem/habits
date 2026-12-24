import { useLayoutEffect, type RefObject } from 'react';

/**
 * Fits a fixed element to the part of the screen the keyboard leaves free.
 * The iPhone keyboard covers the page without resizing it, so CSS alone cannot tell.
 */
export function useVisibleViewport(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const element = ref.current!;
    const fit = () => {
      // While the user pinches to zoom, the visible part is smaller for another reason.
      const zoomed = viewport.scale > 1.01;
      element.style.top = zoomed ? '' : `${viewport.offsetTop}px`;
      element.style.height = zoomed ? '' : `${viewport.height}px`;
    };
    const resize = () => {
      fit();
      const field = document.activeElement;
      if (field?.matches('input') && element.contains(field)) field.scrollIntoView({ block: 'nearest' });
    };
    fit();
    viewport.addEventListener('resize', resize);
    viewport.addEventListener('scroll', fit);
    return () => {
      viewport.removeEventListener('resize', resize);
      viewport.removeEventListener('scroll', fit);
    };
  }, [ref]);
}

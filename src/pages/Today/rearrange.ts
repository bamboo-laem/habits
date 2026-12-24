import { flushSync } from 'react-dom';
import { prefersCalm } from '../../components/prefersCalm';

const GLIDE = { duration: 420, easing: 'cubic-bezier(0.2, 0.9, 0.2, 1)' };

/**
 * Runs a state change that moves rows, then glides every [data-glide] element from where it was.
 * Keeps the scroll position and the focus.
 */
export function rearrange(page: HTMLElement, change: () => void) {
  const parts = prefersCalm() ? [] : [...page.querySelectorAll<HTMLElement>('[data-glide]')];
  const before = parts.map((part) => ({ box: part.getBoundingClientRect(), group: part.dataset.group }));
  const { scrollTop } = page;
  const focused = page.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null;

  flushSync(change);
  page.scrollTop = scrollTop;
  // Moving an element takes its focus away, and folding removes it.
  if (focused && focused !== document.activeElement)
    (focused.isConnected ? focused : page.querySelector<HTMLElement>('[data-fold]'))?.focus({ preventScroll: true });

  parts.forEach((part, i) => {
    if (!part.isConnected) return;
    const { box, group } = before[i]!;
    // Rows that cross each other smear their text, so one that changes place appears once the others have made room.
    if (group !== part.dataset.group) {
      part.animate([{ opacity: 0 }, { opacity: 1 }], { ...GLIDE, delay: 160, fill: 'backwards' });
      return;
    }
    const move = box.top - part.getBoundingClientRect().top;
    if (move) part.animate([{ transform: `translateY(${move}px)` }, { transform: 'none' }], GLIDE);
  });
}

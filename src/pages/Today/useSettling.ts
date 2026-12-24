import { useEffect, useState, type RefObject } from 'react';
import { rearrange } from './rearrange';

/** Without a tap for this long, finished rows move. Sooner, and they would slip away under the finger. */
const SETTLE_AFTER_MS = 1500;

/** The finished habits that have already moved to the end, in the order they did. */
export function useSettling(page: RefObject<HTMLElement | null>, done: string[], isTidy: boolean): string[] {
  const [settled, setSettled] = useState(done);
  const next = [...settled.filter((id) => done.includes(id)), ...done.filter((id) => !settled.includes(id))].join(' ');
  const waiting = !isTidy && next !== settled.join(' ');

  useEffect(() => {
    if (!waiting) return;
    const element = page.current!;
    const settle = () => rearrange(element, () => setSettled(next.split(' ').filter(Boolean)));
    let timer = setTimeout(settle, SETTLE_AFTER_MS);
    const wait = () => {
      clearTimeout(timer);
      timer = setTimeout(settle, SETTLE_AFTER_MS);
    };
    element.addEventListener('pointerdown', wait);
    element.addEventListener('pointerup', wait);
    return () => {
      clearTimeout(timer);
      element.removeEventListener('pointerdown', wait);
      element.removeEventListener('pointerup', wait);
    };
  }, [page, waiting, next]);

  return settled;
}

import { X } from 'lucide-react';
import { createContext, use, useCallback, useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import styles from './Sheet.module.css';
import { GENTLE, SHEET_IN_MS, SHEET_OUT_MS } from './motion';
import { prefersCalm } from './prefersCalm';
import { openSheets } from './openSheets';
import { useDragToClose } from './useDragToClose';
import { useKeyboard } from './useKeyboard';

const CloseContext = createContext<() => void>(() => {});

/** Closes the sheet around this component, with its animation. */
export const useCloseSheet = () => use(CloseContext);

/** Drawn, but not visible. A phone may skip drawing something with no opacity at all. */
const UNSEEN = '0.01';

/**
 * The panel rises only a little, and starts in view. An iPhone drops its picture of what is off the screen,
 * so a panel that came from below the edge was drawn again, piece by piece, while it moved.
 */
function appear(scrim: HTMLElement, panel: HTMLElement) {
  const calm = prefersCalm();
  const show = (part: HTMLElement, frames: Keyframe[], duration: number) => {
    const seen = () => part.style.removeProperty('opacity');
    // Unseen until the animation has really begun, or the finished sheet could flash first.
    part.animate(frames, { duration, easing: GENTLE }).ready.then(seen, seen);
  };
  show(scrim, [{ opacity: UNSEEN }, { opacity: 1 }], calm ? 120 : SHEET_IN_MS);
  show(panel, calm ? [{ opacity: UNSEEN }, { opacity: 1 }] : [
    { opacity: UNSEEN, transform: 'translateY(120px)' }, { opacity: 1, offset: 0.6 }, { opacity: 1, transform: 'none' },
  ], calm ? 120 : SHEET_IN_MS);
}

const awayFrame = () => (prefersCalm() ? { opacity: 0 } : { transform: 'translateY(100%)', translate: 'none' });

interface Props {
  title: string;
  onClose: () => void;
  /** Only as tall as its content, which must keep its height. The whole sheet moves above the keyboard, at the same height. */
  short?: boolean;
  children: ReactNode;
}

/**
 * Render it only while it should be open. It calls onClose once it has slid away.
 * Its height is fixed, so nothing in it moves the sheet: what does not fit scrolls, and the keyboard covers its end.
 * A short one would be covered whole, so it moves up instead.
 */
export function Sheet({ title, onClose, short = false, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();

  useKeyboard(dialog, panel, body);

  const closed = useRef(onClose);
  useLayoutEffect(() => { closed.current = onClose; });

  // A layout effect, because focus only returns to the opener if the dialog closes while still in the page.
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    openSheets.add(element);
    heading.current!.focus({ preventScroll: true });
    const parts = [scrim.current!, panel.current!];
    parts.forEach((part) => { part.style.opacity = UNSEEN; });
    // Two frames for the phone to draw everything, so that nothing arrives late.
    let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => appear(scrim.current!, panel.current!)); });
    return () => {
      cancelAnimationFrame(frame);
      openSheets.remove(element);
      element.close();
    };
  }, []);

  const close = useCallback(() => {
    // Inert also marks a sheet that is already on its way out, so a second tap does nothing.
    if (panel.current!.inert) return;
    panel.current!.inert = true;
    openSheets.remove(dialog.current!);
    const timing: KeyframeAnimationOptions = { duration: prefersCalm() ? 120 : SHEET_OUT_MS, easing: GENTLE, fill: 'forwards' };
    scrim.current!.animate({ opacity: 0 }, timing);
    panel.current!.animate(awayFrame(), timing).onfinish = () => {
      ignoreHeldEnter();
      // Told directly and at once. The dialog's own event comes later, when a quick tap may already have opened
      // the next sheet, which it would then close. Unmounting closes the dialog.
      flushSync(() => closed.current());
    };
  }, []);

  const drag = useDragToClose(panel, close);

  return (
    <dialog ref={dialog} className={styles.layer} aria-labelledby={titleId}
      // React passes this event on to a sheet underneath, which must stay.
      onCancel={(e) => { if (e.target !== e.currentTarget) return; e.preventDefault(); close(); }}
      // Strict mode closes and reopens the dialog at once, and this event arrives after that.
      onClose={(e) => { if (!e.currentTarget.open) onClose(); }}>
      <div ref={scrim} className={styles.scrim} onClick={close} />
      <div ref={panel} className={styles.panel} data-short={short || undefined}>
        <header className={styles.header} {...drag}>
          <h2 ref={heading} id={titleId} className={styles.title} tabIndex={-1}>{title}</h2>
          <button type="button" className={styles.close} aria-label="Close" onClick={close}><X size={20} aria-hidden /></button>
        </header>
        <div ref={body} className={styles.body}>
          <CloseContext value={close}>{children}</CloseContext>
          <div className={styles.room} />
        </div>
      </div>
    </dialog>
  );
}

/** Enter held down keeps repeating, and would click the control that has just regained focus. */
function ignoreHeldEnter() {
  const ignore = (e: KeyboardEvent) => { if (e.key === 'Enter' && e.repeat) e.preventDefault(); };
  document.addEventListener('keydown', ignore, true);
  document.addEventListener('keyup', () => document.removeEventListener('keydown', ignore, true), { once: true, capture: true });
}

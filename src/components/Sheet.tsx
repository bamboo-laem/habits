import { X } from 'lucide-react';
import { createContext, use, useCallback, useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import styles from './Sheet.module.css';
import { prefersCalm } from './prefersCalm';
import { useDragToClose } from './useDragToClose';
import { useKeyboard } from './useKeyboard';

const CloseContext = createContext<() => void>(() => {});

/** Closes the sheet around this component, with its animation. */
export const useCloseSheet = () => use(CloseContext);

const awayFrame = () => (prefersCalm() ? { opacity: 0 } : { transform: 'translateY(100%)' });

/** Render it only while it should be open. It calls onClose once it has slid away. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();

  useKeyboard(dialog, panel);

  // A layout effect, because focus only returns to the opener if the dialog closes while still in the page.
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    heading.current!.focus({ preventScroll: true });
    const opening = [
      scrim.current!.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240 }),
      panel.current!.animate([awayFrame(), {}], { duration: prefersCalm() ? 120 : 380, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' }),
    ];
    // Moves only once the whole sheet has been drawn, or its first frames are skipped and parts arrive late.
    opening.forEach((animation) => animation.pause());
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => opening.forEach((animation) => { if (animation.playState === 'paused') animation.play(); }));
    });
    return () => {
      cancelAnimationFrame(frame);
      element.close();
    };
  }, []);

  const close = useCallback(() => {
    // Inert also marks a sheet that is already on its way out, so a second tap does nothing.
    if (panel.current!.inert) return;
    panel.current!.inert = true;
    const timing: KeyframeAnimationOptions = { duration: prefersCalm() ? 120 : 200, easing: 'ease-out', fill: 'forwards' };
    scrim.current!.animate({ opacity: 0 }, timing);
    panel.current!.animate(awayFrame(), timing).onfinish = () => {
      ignoreHeldEnter();
      dialog.current?.close();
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
      <div ref={panel} className={styles.panel}>
        <header className={styles.header} {...drag}>
          <h2 ref={heading} id={titleId} className={styles.title} tabIndex={-1}>{title}</h2>
          <button type="button" className={styles.close} aria-label="Close" onClick={close}><X size={20} aria-hidden /></button>
        </header>
        <div className={styles.body}><CloseContext value={close}>{children}</CloseContext></div>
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

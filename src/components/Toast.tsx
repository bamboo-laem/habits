import { createContext, use, useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { openSheets } from './openSheets';
import styles from './Toast.module.css';

const VISIBLE_MS = 5000;

interface Message {
  id: number;
  text: string;
  undo: (() => void) | undefined;
  /** The sheets that were open when it came. One that opens later covers it, as it does the page. */
  over: readonly HTMLElement[];
}

type ShowToast = (text: string, undo?: () => void) => void;

const ToastContext = createContext<ShowToast | null>(null);

/**
 * Shows one message at a time, above the tab bar. A new message replaces the last.
 * An open sheet covers the page and takes every tap, so the message is then shown inside it.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<Message | null>(null);
  // Undo must not vanish from under someone who has reached it with a keyboard.
  const [held, setHeld] = useState(false);
  const open = useSyncExternalStore(openSheets.subscribe, openSheets.get);
  const sheet = message?.over.findLast((element) => open.includes(element));

  const show = useCallback<ShowToast>((text, undo) => {
    setHeld(false);
    setMessage((last) => ({ id: (last?.id ?? 0) + 1, text, undo, over: openSheets.get() }));
  }, []);

  useEffect(() => {
    if (!message || held) return;
    const timer = setTimeout(() => setMessage(null), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [message, held]);

  const toast = message && (
    <p key={message.id} className={styles.toast} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      {message.text}
      {message.undo && (
        <button type="button" onClick={() => { message.undo?.(); setHeld(false); setMessage(null); }}>Undo</button>
      )}
    </p>
  );
  return (
    <ToastContext value={show}>
      {children}
      <div className={styles.place} role="status">{!sheet && toast}</div>
      {sheet && toast && createPortal(<div className={`${styles.place} ${styles.inSheet}`} role="status">{toast}</div>, sheet)}
    </ToastContext>
  );
}

export function useToast(): ShowToast {
  const show = use(ToastContext);
  if (!show) throw new Error('useToast needs a ToastProvider.');
  return show;
}

import { createContext, use, useCallback, useEffect, useState, type ReactNode } from 'react';
import styles from './Toast.module.css';

const VISIBLE_MS = 5000;

interface Message {
  id: number;
  text: string;
  undo: (() => void) | undefined;
}

type ShowToast = (text: string, undo?: () => void) => void;

const ToastContext = createContext<ShowToast | null>(null);

/** Shows one message at a time, above the tab bar. A new message replaces the last. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<Message | null>(null);
  // Undo must not vanish from under someone who has reached it with a keyboard.
  const [held, setHeld] = useState(false);

  const show = useCallback<ShowToast>((text, undo) => {
    setHeld(false);
    setMessage((last) => ({ id: (last?.id ?? 0) + 1, text, undo }));
  }, []);

  useEffect(() => {
    if (!message || held) return;
    const timer = setTimeout(() => setMessage(null), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [message, held]);

  return (
    <ToastContext value={show}>
      {children}
      <div className={styles.place} role="status">
        {message && (
          <p key={message.id} className={styles.toast} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
            {message.text}
            {message.undo && (
              <button type="button" onClick={() => { message.undo?.(); setHeld(false); setMessage(null); }}>Undo</button>
            )}
          </p>
        )}
      </div>
    </ToastContext>
  );
}

export function useToast(): ShowToast {
  const show = use(ToastContext);
  if (!show) throw new Error('useToast needs a ToastProvider.');
  return show;
}

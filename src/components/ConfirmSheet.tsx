import { useState, type ReactNode } from 'react';
import styles from './ConfirmSheet.module.css';
import { Failed } from './Failed';
import { Sheet, useCloseSheet } from './Sheet';

/** Resolves to whether it worked. The sheet closes only if it did. */
type Work = () => Promise<boolean>;

interface Props {
  title: string;
  /** What the button does. */
  action: string;
  /** What will happen. */
  children: ReactNode;
  onConfirm: Work;
  onClose: () => void;
  /** It takes something away. */
  danger?: boolean;
  /** A gentler thing to do in its place. */
  instead?: { action: string; onConfirm: Work } | undefined;
  /** Other things to do that leave the question open. */
  more?: ReactNode;
}

export const ConfirmSheet = ({ title, onClose, ...rest }: Props) => <Sheet title={title} onClose={onClose} short><Question {...rest} /></Sheet>;

function Question({ action, children, onConfirm, danger = false, instead, more }: Omit<Props, 'title' | 'onClose'>) {
  const close = useCloseSheet();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function confirm(work: Work) {
    setBusy(true);
    const worked = await work();
    setBusy(false);
    setFailed(!worked);
    if (worked) close();
  }

  return (
    <>
      <p className={styles.text}>{children}</p>
      <div className={styles.actions}>
        <button type="button" className={`button primary ${danger ? 'danger' : ''}`} disabled={busy} onClick={() => void confirm(onConfirm)}>{action}</button>
        {instead && <button type="button" className="button" disabled={busy} onClick={() => void confirm(instead.onConfirm)}>{instead.action}</button>}
        {more}
      </div>
      {failed && <Failed>That did not work, and nothing was changed. Try again.</Failed>}
    </>
  );
}

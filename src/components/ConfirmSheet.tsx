import { useState, type ReactNode } from 'react';
import styles from './ConfirmSheet.module.css';
import { Failed } from './Failed';
import { Sheet, useCloseSheet } from './Sheet';

interface Props {
  title: string;
  /** What the button does. */
  action: string;
  /** What will happen. */
  children: ReactNode;
  /** Resolves to whether it worked. The sheet closes only if it did. */
  onConfirm: () => Promise<boolean>;
  onClose: () => void;
  /** Other things to do instead. */
  more?: ReactNode;
}

export const ConfirmSheet = ({ title, onClose, ...rest }: Props) => <Sheet title={title} onClose={onClose} short><Question {...rest} /></Sheet>;

function Question({ action, children, onConfirm, more }: Omit<Props, 'title' | 'onClose'>) {
  const close = useCloseSheet();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function confirm() {
    setBusy(true);
    const worked = await onConfirm();
    setBusy(false);
    setFailed(!worked);
    if (worked) close();
  }

  return (
    <>
      <p className={styles.text}>{children}</p>
      <div className={styles.actions}>
        <button type="button" className="button primary" disabled={busy} onClick={() => void confirm()}>{action}</button>
        {more}
      </div>
      {failed && <Failed>That did not work, and nothing was changed. Try again.</Failed>}
    </>
  );
}

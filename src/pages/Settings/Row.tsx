import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import styles from './SettingsPage.module.css';

interface Props {
  name: string;
  /** What it is set to. */
  value?: ReactNode;
  /** The same, when it needs a line of its own. */
  note?: string;
  onOpen: () => void;
}

/** One thing to set. A tap opens it. */
export const Row = ({ name, value, note, onOpen }: Props) => (
  <li>
    <button type="button" className={styles.row} onClick={onOpen}>
      <span className={styles.name}>{name}{note && <span className="muted">{note}</span>}</span>
      {value !== undefined && <span className={styles.value}>{value}</span>}
      <ChevronRight size={16} aria-hidden />
    </button>
  </li>
);

/** One thing that is on or off. A tap changes it. */
export const SwitchRow = ({ name, isOn, onChange }: { name: string; isOn: boolean; onChange: (isOn: boolean) => void }) => (
  <li>
    <button type="button" className={styles.row} role="switch" aria-checked={isOn} onClick={() => onChange(!isOn)}>
      <span className={styles.name}>{name}</span>
      <i className={styles.switch} />
    </button>
  </li>
);

import type { CopyInfo } from '../../application/ports';
import { SafetyCopyList } from '../../components/backup/SafetyCopyList';
import { Sheet } from '../../components/Sheet';
import styles from './Sheets.module.css';

export const CopiesSheet = ({ copies, onRestored, onClose }: { copies: CopyInfo[]; onRestored: () => void; onClose: () => void }) => (
  <Sheet title="Safety copies" onClose={onClose} short>
    <p className={styles.text}>Made by the app every day and before anything is deleted or replaced. They do not help if the phone is lost.</p>
    <SafetyCopyList copies={copies} onRestored={onRestored} />
  </Sheet>
);

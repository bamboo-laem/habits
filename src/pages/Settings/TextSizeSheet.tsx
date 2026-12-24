import { saveSettings, useSettings } from '../../app/useSettings';
import { Segmented } from '../../components/Segmented';
import { Sheet } from '../../components/Sheet';
import type { TextSize } from '../../data/settingsStore';
import styles from './Sheets.module.css';

export const TEXT_SIZES: { value: TextSize; label: string }[] = [{ value: 'small', label: 'Small' }, { value: 'medium', label: 'Medium' }, { value: 'large', label: 'Large' }];

/** Shows each choice at once, because the sheet is written in it too. */
export function TextSizeSheet({ onClose }: { onClose: () => void }) {
  const { textSize } = useSettings();
  return (
    <Sheet title="Text size" onClose={onClose} short>
      <p className={styles.text}>All text in the app changes with it.{textSize === 'large' && ' Progress then shows one week at a time.'}</p>
      <Segmented label="Text size" value={textSize} onChange={(value) => saveSettings({ textSize: value })} options={TEXT_SIZES} />
    </Sheet>
  );
}

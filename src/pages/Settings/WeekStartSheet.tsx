import { saveSettings, useSettings } from '../../app/useSettings';
import { Segmented } from '../../components/Segmented';
import { Sheet } from '../../components/Sheet';
import type { WeekStart } from '../../domain/localDate';

export const WEEK_STARTS: { value: WeekStart; label: string }[] = [{ value: 1, label: 'Monday' }, { value: 0, label: 'Sunday' }];

export function WeekStartSheet({ onClose }: { onClose: () => void }) {
  const { weekStart } = useSettings();
  return (
    <Sheet title="Week starts on" onClose={onClose} short>
      <Segmented label="Week starts on" value={weekStart} onChange={(value) => saveSettings({ weekStart: value })} options={WEEK_STARTS} />
    </Sheet>
  );
}

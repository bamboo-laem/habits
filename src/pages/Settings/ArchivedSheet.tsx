import { HabitIcon } from '../../components/HabitIcon';
import { HabitName } from '../../components/HabitName';
import { Sheet } from '../../components/Sheet';
import { useSheets } from '../../components/Sheets';
import type { Habit } from '../../domain/habit';
import styles from './Sheets.module.css';

export function ArchivedSheet({ habits, onClose }: { habits: Habit[]; onClose: () => void }) {
  const { openHabit } = useSheets();
  return (
    <Sheet title="Archived habits" onClose={onClose} short>
      <p className={styles.text}>{habits.length > 0 ? 'They keep their history. Open one to bring it back.' : 'No habit is archived now.'}</p>
      {habits.map((habit) => (
        <button key={habit.id} type="button" className={styles.archived} onClick={() => openHabit(habit)}>
          <HabitIcon name={habit.icon} size={18} /><HabitName>{habit.name}</HabitName>
        </button>
      ))}
    </Sheet>
  );
}

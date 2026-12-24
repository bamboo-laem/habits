import { createContext, use, useMemo, useState, type ReactNode } from 'react';
import { useHabits } from '../app/AppContext';
import type { Habit } from '../domain/habit';
import { AddHabitSheet } from './AddHabitSheet';
import { HabitSheet } from './habit/HabitSheet';
import { STARTER_HABITS } from './starterHabits';
import { useAddHabit } from './useAddHabit';

interface Sheets {
  openAdd: () => void;
  openHabit: (habit: Habit) => void;
}

const SheetsContext = createContext<Sheets | null>(null);

/** Shows the sheets that every screen can open. */
export function SheetsProvider({ children }: { children: ReactNode }) {
  const habits = useHabits() ?? [];
  const [open, setOpen] = useState<'add' | Habit | null>(null);
  const add = useAddHabit();
  const close = () => setOpen(null);
  const sheets = useMemo(() => ({ openAdd: () => setOpen('add'), openHabit: (habit: Habit) => setOpen(habit) }), []);

  // A habit that was just deleted stays until its sheet has slid away.
  const habit = open && open !== 'add' && (habits.find(({ id }) => id === open.id) ?? open);
  const names = new Set(habits.map(({ name }) => name));
  return (
    <SheetsContext value={sheets}>
      {children}
      {open === 'add' && <AddHabitSheet ideas={STARTER_HABITS.filter(({ name }) => !names.has(name))} onAdd={add} onClose={close} />}
      {habit && <HabitSheet key={habit.id} habit={habit} onClose={close} />}
    </SheetsContext>
  );
}

export function useSheets(): Sheets {
  const sheets = use(SheetsContext);
  if (!sheets) throw new Error('useSheets needs a SheetsProvider.');
  return sheets;
}

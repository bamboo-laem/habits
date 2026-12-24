import { createContext, use, useMemo, useState, type ReactNode } from 'react';
import { useHabits } from '../app/AppContext';
import type { Habit } from '../domain/habit';
import type { LocalDate } from '../domain/localDate';
import { AddHabitSheet } from './AddHabitSheet';
import { HabitSheet } from './habit/HabitSheet';
import { SignInSheet } from './online/SignInSheet';
import { STARTER_HABITS } from './starterHabits';
import { useAddHabit } from './useAddHabit';

interface Sheets {
  openAdd: () => void;
  /** The day is the one that can be skipped there. Left out, it is today. */
  openHabit: (habit: Habit, day?: LocalDate) => void;
  /** Here rather than on a screen, because the screens that offer it go away once habits arrive. */
  openSignIn: () => void;
}

const SheetsContext = createContext<Sheets | null>(null);

/** Shows the sheets that every screen can open. */
export function SheetsProvider({ children }: { children: ReactNode }) {
  const habits = useHabits() ?? [];
  const [open, setOpen] = useState<'add' | 'sign-in' | { habit: Habit; day: LocalDate | undefined } | null>(null);
  const add = useAddHabit();
  const close = () => setOpen(null);
  const sheets = useMemo(() => ({ openAdd: () => setOpen('add'), openHabit: (habit: Habit, day?: LocalDate) => setOpen({ habit, day }), openSignIn: () => setOpen('sign-in') }), []);

  // A habit that was just deleted stays until its sheet has slid away.
  const opened = typeof open === 'string' ? null : open;
  const habit = opened && (habits.find(({ id }) => id === opened.habit.id) ?? opened.habit);
  const names = new Set(habits.map(({ name }) => name));
  return (
    <SheetsContext value={sheets}>
      {children}
      {open === 'add' && <AddHabitSheet ideas={STARTER_HABITS.filter(({ name }) => !names.has(name))} onAdd={add} onClose={close} />}
      {open === 'sign-in' && <SignInSheet onClose={close} />}
      {habit && <HabitSheet key={habit.id} habit={habit} day={opened?.day} onClose={close} />}
    </SheetsContext>
  );
}

export function useSheets(): Sheets {
  const sheets = use(SheetsContext);
  if (!sheets) throw new Error('useSheets needs a SheetsProvider.');
  return sheets;
}

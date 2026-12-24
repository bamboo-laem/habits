import { createContext, use, useCallback, useMemo, type ReactNode } from 'react';
import type { HabitService } from '../application/habitService';
import type { HabitRepository } from '../application/ports';
import type { SafetyService } from '../application/safetyService';
import { useToast } from '../components/Toast';
import type { Habit } from '../domain/habit';
import { useKeepSafe } from './useSafety';
import { useWatch } from './useWatch';

interface App {
  repository: HabitRepository;
  service: HabitService;
  safety: SafetyService;
  /** Waits for a save and tells the user if it fails. Resolves to whether it worked. */
  run: (work: Promise<unknown>, done?: string) => Promise<boolean>;
}

const AppContext = createContext<App | null>(null);
const HabitsContext = createContext<Habit[] | undefined>(undefined);

export function AppProvider({ repository, service, safety, children }: Omit<App, 'run'> & { children: ReactNode }) {
  const habits = useWatch(repository.watchHabits);
  useKeepSafe(habits, safety);
  const toast = useToast();

  const run = useCallback(async (work: Promise<unknown>, done?: string) => {
    try {
      await work;
      if (done) toast(done);
      return true;
    } catch (error) {
      console.error(error);
      toast(`That was not saved. ${error instanceof Error ? error.message : 'Try again.'}`);
      return false;
    }
  }, [toast]);

  const app = useMemo(() => ({ repository, service, safety, run }), [repository, service, safety, run]);
  return (
    <AppContext value={app}>
      <HabitsContext value={habits}>{children}</HabitsContext>
    </AppContext>
  );
}

export function useApp(): App {
  const app = use(AppContext);
  if (!app) throw new Error('useApp needs an AppProvider above it.');
  return app;
}

/** Every habit in the user's order, archived ones included. Undefined while loading. */
export const useHabits = () => use(HabitsContext);

import { createContext, use, useCallback, useMemo, type ReactNode } from 'react';
import type { CategoryService } from '../application/categoryService';
import type { HabitService } from '../application/habitService';
import type { OnlineBackup } from '../application/online/onlineBackup';
import type { HabitRepository } from '../application/ports';
import type { SafetyService } from '../application/safetyService';
import { useToast } from '../components/Toast';
import type { Category } from '../domain/category';
import type { Habit } from '../domain/habit';
import { useOnlineRuns } from './useOnlineRuns';
import { useKeepSafe } from './useSafety';
import { useWatch } from './useWatch';

interface App {
  repository: HabitRepository;
  service: HabitService;
  categoryService: CategoryService;
  safety: SafetyService;
  /** Null in a build that has no server to back up to. */
  online: OnlineBackup | null;
  /** Waits for a save and tells the user if it fails. Resolves to whether it worked. */
  run: (work: Promise<unknown>, done?: string) => Promise<boolean>;
}

export const AppContext = createContext<App | null>(null);
const HabitsContext = createContext<Habit[] | undefined>(undefined);
const CategoriesContext = createContext<Category[] | undefined>(undefined);

export function AppProvider({ repository, service, categoryService, safety, online, children }: Omit<App, 'run'> & { children: ReactNode }) {
  const habits = useWatch(repository.watchHabits);
  const categories = useWatch(repository.watchCategories);
  useKeepSafe(habits, safety);
  useOnlineRuns(online);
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

  const app = useMemo(() => ({ repository, service, categoryService, safety, online, run }), [repository, service, categoryService, safety, online, run]);
  return (
    <AppContext value={app}>
      <HabitsContext value={habits}>
        <CategoriesContext value={categories}>{children}</CategoriesContext>
      </HabitsContext>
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
/** Every category in the user's order. Undefined while loading. */
export const useCategories = () => use(CategoriesContext);

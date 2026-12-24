import { useNavigate } from 'react-router';
import { useApp } from '../app/AppContext';
import { useCollapsed } from '../app/useCollapsed';
import { useToday } from '../app/useToday';
import type { HabitDraft } from '../domain/habit';
import { UNCATEGORIZED } from '../domain/sections';
import type { TodayState } from './dayState';
import { useToast } from './Toast';

/** Saves a new habit and shows it on Today. Resolves to whether it was saved. */
export function useAddHabit() {
  const { service, run } = useApp();
  const today = useToday();
  const toast = useToast();
  const navigate = useNavigate();
  const { unfold } = useCollapsed();

  return async (draft: HabitDraft) => {
    const adding = service.create([draft], today);
    if (!(await run(adding))) return false;
    const id = (await adding)[0]!;
    unfold(draft.categoryId ?? UNCATEGORIZED);
    void navigate('/', { state: { added: id } satisfies TodayState });
    toast(`${draft.name.trim()} added`, () => void run(service.delete({ id })));
    return true;
  };
}

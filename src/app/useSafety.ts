import { useEffect, useRef, useState } from 'react';
import { dataState, type DataState, type KnownHabits } from '../application/dataState';
import type { CopyInfo } from '../application/ports';
import type { SafetyService } from '../application/safetyService';
import type { Habit } from '../domain/habit';
import { useApp, useHabits } from './AppContext';
import { saveSettings, useSettings } from './useSettings';
import { useToday } from './useToday';

/** Long enough for the first screen to have loaded. */
const COPY_DELAY_MS = 5000;

/** Remembers how many habits there are, and makes the daily safety copy. For the top of the app. */
export function useKeepSafe(habits: Habit[] | undefined, safety: SafetyService) {
  const today = useToday();
  const count = habits?.length ?? 0;
  const seen = useRef(false);

  useEffect(() => {
    // None at the start may mean that they were lost. None after some were seen means the user removed them.
    if (count === 0 && !seen.current) return;
    seen.current = true;
    saveSettings({ known: { count, date: today } });
  }, [count, today]);

  const hasHabits = count > 0;
  useEffect(() => {
    if (!hasHabits) return;
    const copy = () => void safety.copyOnceADay().catch(console.error);
    const timer = setTimeout(copy, COPY_DELAY_MS);
    // For someone who never keeps the app open that long.
    const onHide = () => { if (document.hidden) copy(); };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [hasHabits, today, safety]);
}

interface FoundData {
  state: DataState;
  /** What was there when habits were last seen. */
  known: KnownHabits | null;
  /** Newest first, and only filled in when there are no habits. */
  copies: CopyInfo[];
  /** For a user who does not want the missing habits back. */
  startFresh: () => void;
}

/** Tells a new user from one whose habits are missing. Undefined while loading. */
export function useDataState(): FoundData | undefined {
  const { safety } = useApp();
  const habits = useHabits();
  const { known } = useSettings();
  const today = useToday();
  const [copies, setCopies] = useState<CopyInfo[]>();
  const isEmpty = habits?.length === 0;

  useEffect(() => {
    if (!isEmpty) return;
    let wanted = true;
    const show = (found: CopyInfo[]) => { if (wanted) setCopies(found); };
    safety.listCopies().then(show, (error: unknown) => {
      console.error(error);
      show([]);
    });
    return () => { wanted = false; };
  }, [isEmpty, safety]);

  if (!habits || (isEmpty && !copies)) return undefined;
  return {
    state: dataState(habits.length, known, copies?.length ?? 0),
    known,
    copies: copies ?? [],
    startFresh: () => saveSettings({ known: { count: 0, date: today } }),
  };
}

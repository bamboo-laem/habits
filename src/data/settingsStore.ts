import type { KnownHabits } from '../application/dataState';
import type { WeekStart } from '../domain/localDate';

export interface Settings {
  weekStart: WeekStart;
  /** ISO time of the last export, or null if there has not been one. */
  lastBackup: string | null;
  /** Null until the first habit has been seen. */
  known: KnownHabits | null;
}

const KEY = 'habit-tracker.settings';
const DEFAULTS: Settings = { weekStart: 1, lastBackup: null, known: null };

function load(): Settings {
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>) };
  } catch {
    return DEFAULTS;
  }
}

let current = load();
const listeners = new Set<() => void>();

export const settingsStore = {
  get: () => current,
  set: (change: Partial<Settings>) => {
    current = { ...current, ...change };
    try {
      localStorage.setItem(KEY, JSON.stringify(current));
    } catch {
      // Preferences still apply until the app closes.
    }
    listeners.forEach((listener) => listener());
  },
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};

import type { KnownHabits } from '../application/dataState';
import type { WeekStart } from '../domain/localDate';
import type { Period } from '../domain/period';

/** A code for the online backup that was asked for and not typed in yet. Without the code itself, it opens nothing. */
export interface PendingCode {
  email: string;
  challenge: string;
  /** In milliseconds. */
  askedAt: number;
}

export type TextSize = 'small' | 'medium' | 'large';

export interface Settings {
  weekStart: WeekStart;
  /** ISO time of the last export, or null if there has not been one. */
  lastBackup: string | null;
  /** Null until the first habit has been seen. */
  known: KnownHabits | null;
  /** The id of a palette. One that this version does not know shows as the spectrum. */
  palette: string;
  /** The stops of the user's own palette, or null until there is one. */
  ownColors: string[] | null;
  textSize: TextSize;
  sound: boolean;
  /** What Progress shows. */
  period: Period;
  /** The keys of the sections that are folded on Today. */
  collapsed: string[];
  pendingCode: PendingCode | null;
}

const KEY = 'habit-tracker.settings';
const DEFAULTS: Settings = { weekStart: 1, lastBackup: null, known: null, palette: 'spectrum', ownColors: null, textSize: 'small', sound: true, period: 'twoWeeks', collapsed: [], pendingCode: null };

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

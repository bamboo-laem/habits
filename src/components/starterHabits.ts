import type { HabitDraft } from '../domain/habit';

const check = { kind: 'check', unit: '', target: 1, step: 1, schedule: { type: 'daily' }, display: 'grid' } as const;
const amount = { ...check, kind: 'amount', display: 'bars' } as const;

/** Offered as one-tap ideas. They get their place in the spectrum when they are added. */
export const STARTER_HABITS: HabitDraft[] = [
  { ...check, name: 'Wake up early', icon: 'sun' },
  { ...amount, name: 'Drink water', icon: 'water', unit: 'glasses', target: 8 },
  { ...amount, name: 'Read', icon: 'book', unit: 'pages', target: 20, step: 5 },
  { ...check, name: 'Gym', icon: 'dumbbell', schedule: { type: 'weekly', times: 3 } },
  { ...amount, name: 'Steps', icon: 'footprints', unit: 'steps', target: 8000, step: 1000 },
  { ...check, name: 'Sleep early', icon: 'moon' },
  { ...check, name: 'Eat breakfast', icon: 'breakfast' },
  { ...check, name: 'Stretch', icon: 'stretch' },
  { ...check, name: 'Journal', icon: 'notebook' },
  { ...check, name: 'Build apps', icon: 'code' },
];

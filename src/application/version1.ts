import type { HabitV2 } from './version2';

/** The stretch of the spectrum that each version 1 color becomes. Sharing a color means sharing its stretch. */
const STRETCHES = {
  red: [0, 0.14],
  orange: [0.14, 0.28],
  yellow: [0.28, 0.42],
  green: [0.42, 0.56],
  teal: [0.56, 0.64],
  sky: [0.64, 0.71],
  blue: [0.71, 0.85],
  indigo: [0.85, 0.92],
  violet: [0.92, 0.97],
  pink: [0.97, 1],
} as const;

export type ColorV1 = keyof typeof STRETCHES;
export const COLORS_V1 = Object.keys(STRETCHES) as ColorV1[];

export type HabitV1 = Omit<HabitV2, 'wave'> & { color: ColorV1 };

/** Gives version 1 habits their waves. The database upgrade and old backup files both use this. */
export function habitsFromVersion1(habits: HabitV1[]): HabitV2[] {
  const inOrder = [...habits].sort((a, b) => a.order - b.order);
  return inOrder.map(({ color, ...habit }) => {
    const alike = inOrder.filter((other) => other.color === color);
    const place = alike.findIndex((other) => other.id === habit.id) / alike.length;
    const [from, to] = STRETCHES[color];
    return { ...habit, wave: from + (to - from) * place };
  });
}

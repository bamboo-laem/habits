export interface Category {
  id: string;
  name: string;
  order: number;
}

const MAX_LENGTH = 24;
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** What is wrong with a name, or null. `others` are the categories it must differ from. */
export function categoryNameError(name: string, others: readonly Category[]): string | null {
  if (!name.trim()) return 'Give the category a name.';
  if (name.trim().length > MAX_LENGTH) return `Keep the name to ${MAX_LENGTH} characters.`;
  if (others.some((other) => sameName(other.name, name))) return 'You already have a category with that name.';
  return null;
}

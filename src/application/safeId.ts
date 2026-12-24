import type { Snapshot } from './ports';

const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;
export const isSafeId = (id: string) => SAFE_ID.test(id);

/**
 * An imported file can hold ids that the server does not take. The new one depends only on the old one, so that the
 * same file gives the same habits on every phone.
 */
export async function safeId(id: string): Promise<string> {
  if (isSafeId(id)) return id;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id));
  return `i-${Array.from(new Uint8Array(digest).slice(0, 20), (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

/** Done to a file before it is restored, so that a second time it still replaces the habits of the first. */
export async function withSafeIds({ habits, entries, categories }: Snapshot): Promise<Snapshot> {
  const ids = [...habits, ...categories].map(({ id }) => id).filter((id) => !isSafeId(id));
  if (ids.length === 0) return { habits, entries, categories };
  const safe = new Map(await Promise.all(ids.map(async (id) => [id, await safeId(id)] as const)));
  const idOf = (id: string) => safe.get(id) ?? id;
  return {
    habits: habits.map((habit) => ({ ...habit, id: idOf(habit.id), ...(habit.categoryId && { categoryId: idOf(habit.categoryId) }) })),
    entries: entries.map((entry) => ({ ...entry, habitId: idOf(entry.habitId) })),
    categories: categories.map((category) => ({ ...category, id: idOf(category.id) })),
  };
}

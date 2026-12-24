import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, test } from 'vitest';
import { categoryNameError, type Category } from '../src/domain/category';
import { habitsOn } from '../src/domain/due';
import { groupByCategory } from '../src/domain/sections';
import { d, firstOf, habit, logOf, openApp, skipped } from './helpers';

const today = d('2026-12-24');
const morning: Category = { id: 'm', name: 'Morning', order: 0 };
const work: Category = { id: 'w', name: 'Work', order: 1 };

describe('sections of a day', () => {
  const habits = [
    habit({ id: 'a' }), habit({ id: 'b', categoryId: 'w' }), habit({ id: 'c', categoryId: 'm' }),
    habit({ id: 'd', categoryId: 'w' }), habit({ id: 'e', categoryId: 'deleted' }), habit({ id: 'f', categoryId: 'w' }),
  ];
  const logs = new Map([['b', logOf(today)], ['d', new Map([[today, skipped(today, 'd')]])]]);
  const day = habitsOn(habits, logs, today, 1);
  const sections = (categories: Category[]) => groupByCategory(day, categories, logs).map(({ key, due, skipped: letOff, done, total }) =>
    `${key}: ${due.map((h) => h.id).join('')} (${letOff.map((h) => h.id).join('')}) ${done}/${total}`);

  test('follow the order of the categories, with the rest last', () => {
    expect(sections([morning, work])).toEqual(['m: c () 0/1', 'w: bf (d) 1/2', 'uncategorized: ae () 0/2']);
    expect(sections([work, morning])[0]).toBe('w: bf (d) 1/2');
  });
  test('without categories there is one, with nothing to put in a header', () => {
    expect(sections([])).toEqual(['uncategorized: abcef (d) 1/5']);
    expect(groupByCategory(day, [], logs)[0]!.category).toBeNull();
  });
  test('a section of only skipped habits is kept, an empty one is not', () => {
    const onlySkipped = { date: today, due: [], skipped: [habits[3]!] };
    expect(groupByCategory(onlySkipped, [morning, work], logs)).toMatchObject([{ key: 'w', done: 0, total: 0 }]);
  });
});

test('names are needed, short, and different whatever their case', () => {
  expect(categoryNameError('Evening', [morning])).toBeNull();
  expect(categoryNameError('  ', [])).toContain('name');
  expect(categoryNameError(` ${'x'.repeat(24)} `, [])).toBeNull();
  expect(categoryNameError('x'.repeat(25), [])).toContain('24');
  expect(categoryNameError(' mORNING ', [morning])).toContain('already');
});

describe('saving categories', () => {
  let app: ReturnType<typeof openApp>;
  beforeEach(() => { app = openApp(); });
  const all = async () => (await app.repo.readAll()).categories;
  const names = async () => (await firstOf(app.repo.watchCategories)).map(({ name }) => name);
  const make = async (...list: string[]) => {
    for (const name of list) await app.categoryService.create(name);
    return all();
  };

  test('create, rename and reorder', async () => {
    const [a, b, c] = await make(' A ', 'B', 'C');
    await app.categoryService.rename(b!, ' b ');
    await app.categoryService.reorder([c!.id, a!.id]);
    expect(await names()).toEqual(['C', 'A', 'b']);
    expect((await all()).map(({ order }) => order)).toEqual([0, 1, 2]);
  });
  test('a name is taken only once, also at the same moment', async () => {
    const results = await Promise.allSettled([app.categoryService.create('Work'), app.categoryService.create('work')]);
    expect(results.map(({ status }) => status)).toEqual(['fulfilled', 'rejected']);
    const [other] = (await make('Home')).slice(1);
    await expect(app.categoryService.rename(other!, 'WORK')).rejects.toThrow('already');
    expect(await names()).toEqual(['Work', 'Home']);
  });
  test('deleting one keeps its habits, and undo puts them back in it', async () => {
    const [a, b, c] = await make('A', 'B', 'C');
    await app.service.create([habit({ categoryId: b!.id })], today);
    const before = await app.repo.readAll();
    const sectionNames = async () => {
      const { habits, categories } = await app.repo.readAll();
      return groupByCategory(habitsOn(habits, new Map(), today, 1), categories, new Map()).map(({ category }) => category?.name ?? null);
    };
    await app.categoryService.delete(b!);
    expect(await all()).toEqual([a, c]);
    expect(await sectionNames()).toEqual([null]);
    await app.categoryService.undoDelete(b!);
    await app.categoryService.undoDelete(b!);
    expect(await app.repo.readAll()).toEqual(before);
    expect(await sectionNames()).toEqual(['B']);
  });
  test('undo is refused when the name was given away', async () => {
    const [a] = await make('A');
    await app.categoryService.delete(a!);
    await make('a');
    await expect(app.categoryService.undoDelete(a!)).rejects.toThrow('already');
  });
});

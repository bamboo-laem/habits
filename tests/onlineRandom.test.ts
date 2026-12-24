import 'fake-indexeddb/auto';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import type { HabitsWithEntries } from '../src/application/ports';
import { addDays } from '../src/domain/localDate';
import { d, habit } from './helpers';
import { newPhone } from './onlinePhone';
import { hasServer, openServer, type TestServer } from './onlineServer';

let online: TestServer;

function randomFrom(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** Three phones, a network that fails half the time, and people who do things in any order. */
describe.skipIf(!hasServer)('online backup, with random use', () => {
  beforeAll(async () => { online = await openServer(); }, 30_000);
  afterAll(() => online.close());

  test.each([1, 2, 3, 4, 5, 6])('nothing is lost and all phones end up the same (%i)', { timeout: 60_000 }, async (seed) => {
    const random = randomFrom(seed);
    const pick = <T>(items: T[]) => items[Math.floor(random() * items.length)]!;
    const email = `random${seed}@example.com`;
    const phones = [newPhone(online), newPhone(online), newPhone(online)];
    for (const phone of phones) await phone.signIn(email);
    const undo: { phone: (typeof phones)[number]; removed: HabitsWithEntries }[] = [];
    const everDeleted = new Set<string>();
    const kept = new Set<string>();
    const lastTap = new Map<string, number>();
    const ownDay = (phone: (typeof phones)[number]) => d(`2025-11-0${phones.indexOf(phone) + 1}`);
    let count = 0;
    let signIns = 0;
    let day = 0;

    for (let step = 0; step < 90; step++) {
      const phone = pick(phones);
      const { habits } = await phone.repo.readAll();
      const one = habits.length > 0 ? pick(habits) : null;
      const action = random();
      if (!one || action < 0.12) {
        const id = `h${++count}`;
        await phone.repo.addHabits(() => [habit({ id, name: `Habit ${count}`, order: count })]);
        kept.add(id);
      } else if (action < 0.5) {
        // Each day is logged by one phone only, so it has to arrive.
        const date = addDays(d('2026-01-01'), ++day);
        await phone.log(one.id, date, 1);
        kept.add(`${one.id} ${date}`);
      } else if (action < 0.6) {
        await phone.log(one.id, '2025-12-25', pick([null, 1, 2, 3]));
      } else if (action < 0.68) {
        await phone.save({ ...one, name: `Renamed ${step}` });
      } else if (action < 0.73) {
        everDeleted.add(one.id);
        undo.push({ phone, removed: await phone.service.delete(one) });
      } else if (action < 0.76 && undo.length > 0) {
        const { phone: same, removed } = undo.pop()!;
        await same.service.undoDelete(removed);
      } else if (action < 0.8) {
        // The app is closed and opened again. Now and then the phone has lost its days, or the user signs out and in.
        await phone.sync();
        const what = random();
        if (what < 0.4) await phone.db.table('entries').clear();
        else if (what < 0.6 && signIns++ < 2) {
          await phone.backup.signOut();
          await phone.log(one.id, ownDay(phone), 4);
          lastTap.set(`${one.id} ${ownDay(phone)}`, 4);
          await phone.signIn(email);
        }
        phone.stop();
        const again = newPhone(online, phone.name);
        phones[phones.indexOf(phone)] = again;
        for (const item of undo) if (item.phone === phone) item.phone = again;
        await new Promise((resolve) => setTimeout(resolve, 20));
      } else {
        online.network.fails = () => pick([null, null, 'before', 'after']);
        online.network.during = async () => {
          const what = random();
          if (what < 0.2) {
            const date = addDays(d('2026-01-01'), ++day);
            await phone.log(one.id, date, 1);
            kept.add(`${one.id} ${date}`);
          } else if (what < 0.75) {
            // Only this phone's own taps on its own day count, so the last of them has to win.
            const value = 1 + Math.floor(random() * 9);
            await phone.log(one.id, ownDay(phone), value);
            lastTap.set(`${one.id} ${ownDay(phone)}`, value);
          } else if (what < 0.85) await phone.save({ ...one, name: `Renamed during ${step}` });
        };
        await phone.backup.run();
        online.network.during = null;
        online.network.fails = null;
      }
    }

    for (let round = 0; round < 3; round++) for (const phone of phones) await phone.sync();
    const [first, second, third] = await Promise.all(phones.map((phone) => phone.contents()));
    expect(second).toEqual(first);
    expect(third).toEqual(first);
    const found = new Set([...first!.habits.map(({ id }) => id), ...first!.entries.map(({ habitId, date }) => `${habitId} ${date}`)]);
    expect([...kept].filter((key) => !everDeleted.has(key.split(' ')[0]!) && !found.has(key))).toEqual([]);

    const values = new Map(first!.entries.map(({ habitId, date, value }) => [`${habitId} ${date}`, value]));
    for (const [key, value] of lastTap) if (!everDeleted.has(key.split(' ')[0]!)) expect([key, values.get(key)]).toEqual([key, value]);

    // And a new phone gets the same.
    const fresh = newPhone(online);
    await fresh.signIn(email);
    await fresh.sync();
    expect(await fresh.contents()).toEqual(first);
  });
});

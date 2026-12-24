// Sample habits and history, held in memory. Each design gets its own copy.
const pad = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const toDate = (day) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d); };
export const shift = (day, by) => { const d = toDate(day); d.setDate(d.getDate() + by); return iso(d); };
export const TODAY = iso(new Date());
const formatters = new Map(); // building one is slow, and every tap draws seven dates
export function format(day, options) {
  const key = JSON.stringify(options);
  if (!formatters.has(key)) formatters.set(key, new Intl.DateTimeFormat(undefined, options));
  return formatters.get(key).format(toDate(day));
}
export const dayName = (day) => (day === TODAY ? 'Today' : day === shift(TODAY, -1) ? 'Yesterday' : format(day, { weekday: 'long' }));
export const number = (n) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });
const weekStart = (day) => shift(day, -((toDate(day).getDay() + 6) % 7));

const check = { kind: 'check', unit: '', target: 1, step: 1, perWeek: 0 };
const SAMPLE = [
  { ...check, name: 'Wake up early', icon: 'sun', doneToday: 1, rate: 0.86 },
  { ...check, name: 'Eat breakfast', icon: 'food', doneToday: 1, rate: 0.92 },
  { ...check, name: 'Drink water', icon: 'water', kind: 'amount', unit: 'glasses', target: 8, doneToday: 3, rate: 0.7 },
  { ...check, name: 'Build apps', icon: 'code', rate: 0.74 },
  { ...check, name: 'Steps', icon: 'steps', kind: 'amount', unit: 'steps', target: 8000, step: 1000, doneToday: 5000, rate: 0.62 },
  { ...check, name: 'Gym', icon: 'gym', perWeek: 3, rate: 0.4 },
  { ...check, name: 'Read', icon: 'book', kind: 'amount', unit: 'pages', target: 20, step: 5, rate: 0.66 },
  { ...check, name: 'Sleep early', icon: 'moon', rate: 0.58 },
];
const MORE = [
  ['Stretch', 'stretch'], ['Write in my journal', 'journal'], ['Floss', 'floss'], ['Walk the dog', 'dog'], ['No phone in bed', 'phone'], ['Practise guitar scales and one song', 'other'],
  ['Vitamins', 'food'], ['Cold shower', 'water'], ['Review flashcards', 'book'], ['Spanish lesson', 'book'], ['Plan tomorrow', 'journal'], ['Tidy the desk', 'other'],
  ['Meditate', 'moon'], ['Eat a vegetable with every meal', 'food'], ['Water the plants', 'water'], ['Call Mum or Dad', 'phone'], ['Push-ups', 'gym'], ['Sunscreen', 'sun'],
  ['Read one paper on photonics', 'book'], ['Inbox to zero', 'other'], ['No sugar', 'food'], ['Lunch outside', 'sun'], ['Commit some code', 'code'], ['Back exercises', 'stretch'],
  ['Budget check', 'journal'], ['Make the bed', 'moon'], ['Cook dinner at home', 'food'], ['Take the stairs', 'steps'], ['Sketch', 'other'], ['Chess puzzle', 'other'],
  ['Skincare', 'floss'], ['Text a friend', 'phone'], ['Lights off by eleven', 'moon'], ['Learn five new words', 'book'], ['Run', 'steps'], ['No coffee after two', 'food'],
  ['Piano', 'other'], ['Clean the kitchen before going to bed', 'other'], ['Mobility', 'stretch'], ['Listen to a lecture', 'phone'], ['Fruit', 'food'], ['Brush the cat', 'dog'],
  ['Squats', 'gym'], ['Gratitude note', 'journal'], ['Work on the thesis', 'code'], ['Back up photos', 'code'], ['Laundry', 'other'], ['Open the windows', 'sun'],
  ['Breathing exercise', 'stretch'], ['Solve one physics problem', 'book'], ['Ten minutes of cleaning', 'other'], ['Herbal tea', 'water'],
].map(([name, icon], i) => ({ ...check, name, icon, perWeek: i % 9 === 4 ? 2 : 0, doneToday: i % 3 === 0 ? 1 : 0, rate: 0.45 + ((i * 7) % 10) / 20 }));
const EVERY_SAMPLE = [...SAMPLE, ...MORE];

/** A hue is a place in the spectrum, 0 (red) to 7 (violet). The first is the amber of a sodium lamp; each later one takes the middle of the widest gap, so no line ever moves. */
export function openHue(habits) {
  if (!habits.length) return 1.4;
  const taken = [0, ...habits.map((h) => h.hue).sort((a, b) => a - b), 7];
  const gaps = taken.slice(1).map((hue, i) => hue - taken[i]);
  const widest = Math.max(...gaps);
  const ties = gaps.flatMap((gap, i) => (gap > widest - 1e-9 ? [i] : []));
  const pick = ties[Math.floor(((habits.length * 0.618034) % 1) * ties.length)]; // the golden ratio spreads equal choices over the whole width
  return taken[pick] + widest / 2;
}

export function createStore(count = SAMPLE.length) {
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const log = new Map();
  const listeners = new Set();
  const key = (habit, day) => `${habit.id}|${day}`;

  let habits = [];
  for (const [i, { doneToday, rate, ...habit }] of EVERY_SAMPLE.slice(0, count).entries()) {
    const h = { ...habit, id: `h${i}`, hue: count >= 8 && i < 8 ? i : openHue(habits), start: shift(TODAY, -170) };
    for (let n = 1; n <= 170; n++) {
      const day = shift(TODAY, -n);
      const gymDay = [1, 3, 5].includes(toDate(day).getDay());
      const hit = h.perWeek ? gymDay && random() < 0.85 && day < weekStart(TODAY) : random() < rate + (n < 9 ? 0.2 : 0);
      const part = h.kind === 'amount' && random() < 0.7 ? Math.max(1, Math.floor((h.target / h.step) * random())) * h.step : 0;
      const value = hit ? h.target : Math.min(part, h.target - h.step);
      if (value > 0) log.set(key(h, day), value);
    }
    if (doneToday && count > 1) log.set(key(h, TODAY), doneToday);
    habits.push(h);
  }

  const changed = () => listeners.forEach((f) => f());
  const s = {
    get habits() { return habits; },
    subscribe: (f) => listeners.add(f),
    value: (h, day) => log.get(key(h, day)) ?? 0,
    share: (h, day) => Math.min(1, s.value(h, day) / h.target),
    done: (h, day) => s.value(h, day) >= h.target,
    set(h, day, value) {
      if (value > 0) log.set(key(h, day), Math.round(value * 100) / 100);
      else log.delete(key(h, day));
      changed();
    },
    weekCount(h, day) {
      const from = weekStart(day);
      return Array.from({ length: 7 }, (_, i) => shift(from, i)).filter((d) => d <= day && s.done(h, d)).length;
    },
    /** A weekly habit stops asking once its week is complete. */
    due: (h, day) => day >= h.start && (!h.perWeek || s.done(h, day) || s.weekCount(h, day) < h.perWeek),
    dueOn: (day) => habits.filter((h) => s.due(h, day)),
    left: (day) => s.dueOn(day).filter((h) => !s.done(h, day)).length,
    run(h) {
      let day = s.done(h, TODAY) ? TODAY : shift(TODAY, -1);
      let n = 0;
      for (; s.done(h, day); day = shift(day, -1)) n++;
      return n;
    },
    recent: (h) => Array.from({ length: 30 }, (_, i) => shift(TODAY, -i)).filter((d) => s.done(h, d)).length,
    /** Says something true and encouraging. A broken streak shows the longer view, not a zero. */
    note(h) {
      if (h.perWeek) return `${s.weekCount(h, TODAY)} of ${h.perWeek} this week`;
      if (h.start === TODAY) return 'Starts today';
      const run = s.run(h);
      return run > 1 ? `${run} days in a row` : `${s.recent(h)} of 30 days`;
    },
    amount: (h, day) => `${number(s.value(h, day))} of ${number(h.target)} ${h.unit}`,
    add(habit) {
      const h = { ...check, ...habit, hue: openHue(habits), id: `n${Date.now()}`, start: TODAY };
      habits = [...habits, h];
      changed();
      return h;
    },
    remove(h) {
      const before = habits;
      habits = habits.filter((x) => x !== h);
      changed();
      return () => { habits = before; changed(); };
    },
  };
  return s;
}

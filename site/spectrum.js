import { blaze, palette, place, reach, RED_TO_VIOLET, spectrogram, sunlight } from './light.js';
import { $, calm, esc, icon, keyed, strip, title } from './phone.js';
import { format, shift, TODAY, toDate } from './store.js';

const CROWDED = 8; // above this many habits, finished ones fold away
const SETTLE_AFTER = 1500; // ms without a tap before finished rows move
const GLIDE = { duration: 420, easing: 'cubic-bezier(0.2, 0.9, 0.2, 1)' };
const BANDS = 12; // most lines a day picture can show clearly
const DAYS = 28;
const DAY_HEIGHT = 12;

const SUNLIGHT = `url(${sunlight().toDataURL()})`;
const byHue = (list) => [...list].sort((a, b) => a.hue - b.hue);
const longDate = (day) => format(day, { weekday: 'long', day: 'numeric', month: 'long' });

function showEmpty(view, ctx, name) {
  clearTimeout(view.settling);
  view.settling = 0;
  view.innerHTML = `<div class="light full"><i class="sun" style="background-image:${SUNLIGHT}"></i></div><h1>${name}</h1>
    <div class="empty"><p>Each habit is a line of light. Finish them all and you get the whole spectrum.</p><button class="main">Add your first habit</button></div>`;
  $(view, '.main').onclick = () => $(ctx.root, '.add').click();
}

/** A day in a few pixels. A crowd of habits is averaged into bands, so the picture stays readable. */
function dayPicture(ctx, day, due, done) {
  const share = (h) => ctx.store.share(h, day);
  let lines = due.map((h) => ({ hue: h.hue, share: share(h) }));
  if (due.length > BANDS) {
    lines = Array.from({ length: BANDS }, (_, i) => {
      const band = due.filter((h) => Math.min(BANDS - 1, Math.floor((h.hue / RED_TO_VIOLET) * BANDS)) === i);
      return { hue: ((i + 0.5) / BANDS) * RED_TO_VIOLET, share: band.reduce((sum, h) => sum + share(h), 0) / (band.length || 1) };
    });
  }
  const full = done > 0 && done === due.length;
  return `<b${full ? ` class="full" style="background-image:${SUNLIGHT}"` : ''}>${lines.map((l) => `<i style="${ctx.color(l)};left:${place(l.hue) * 100}%;--s:${l.share}"></i>`).join('')}</b>`;
}

function buildLines(el, habits, ctx) {
  el.style.setProperty('--reach', reach(habits.length));
  el.innerHTML = habits.map((h) => `<i data-id="${h.id}" style="${ctx.color(h)};left:${place(h.hue) * 100}%"></i>`).join('');
  habits.forEach((h, i) => el.children[i].append(blaze(h.hue, habits.length)));
}

const rowHtml = (h, ctx) => `<div class="row" data-id="${h.id}" style="${ctx.color(h)}">
  <button class="past" aria-label="History of ${esc(h.name)}">${icon(h.icon)}<strong>${esc(h.name)}</strong></button>
  <button class="log"><small></small><span class="lamp">${icon('check')}</span></button></div>`;

/** Runs a change to the layout, then glides everything from where it was. Keeps scroll and focus. */
function rearrange(view, animated, change) {
  const parts = animated ? [...view.querySelectorAll('.light, header, .days, .row, .fold')].filter((el) => el.offsetParent) : [];
  const before = parts.map((el) => ({ box: el.getBoundingClientRect(), parent: el.parentNode }));
  const { scrollTop } = view;
  const focused = view.contains(document.activeElement) ? document.activeElement : null;
  change();
  view.scrollTop = scrollTop;
  if (focused && focused !== document.activeElement) (focused.offsetParent ? focused : $(view, '.fold')).focus({ preventScroll: true });
  parts.forEach((el, i) => {
    const now = el.getBoundingClientRect();
    if (!now.height) return;
    const { box, parent } = before[i];
    if (parent !== el.parentNode) return el.animate([{ opacity: 0 }, { opacity: 1 }], { ...GLIDE, delay: 160, fill: 'backwards' }); // appears once the others have made room
    const move = box.top - now.top;
    const grow = el.matches('.light') ? box.height / now.height : 1;
    if (move || grow !== 1) el.animate([{ transform: `translateY(${move}px) scaleY(${grow})` }, { transform: 'none' }], GLIDE);
  });
}

/** Puts finished habits below the open ones, in the order they were finished. */
function settle(view, animated) {
  clearTimeout(view.settling);
  view.settling = 0;
  if (animated && !$(view, '.row:not(.lit)') && view.querySelectorAll('.row').length <= CROWDED) return; // all lit and all visible: nothing to tidy
  rearrange(view, animated && !calm() && !view.hidden, () => {
    const open = [...view.querySelectorAll('.row:not(.lit)')].sort((a, b) => a.dataset.order - b.dataset.order);
    $(view, '.finished').append(...view.querySelectorAll('.open .lit'));
    $(view, '.open').append(...open);
    const finished = $(view, '.finished').children.length;
    const fold = $(view, '.fold');
    fold.hidden = open.length + finished <= CROWDED || !finished;
    fold.textContent = `${finished} done`;
    $(view, '.finished').hidden = !fold.hidden && fold.getAttribute('aria-expanded') === 'false';
  });
}

function settleSoon(view) {
  clearTimeout(view.settling);
  view.settling = setTimeout(() => settle(view, true), SETTLE_AFTER);
}

/** The bloom: like a slit opening, light spreads up and down, flares once, and stays. */
function burst(light) {
  if (calm()) return;
  const [sun, flare] = light.querySelectorAll('.sun');
  sun.animate([{ opacity: 0, transform: 'scaleY(0.55)' }, { opacity: 1, offset: 0.3 }, { opacity: 1, transform: 'none' }], { duration: 1000, delay: 140, fill: 'backwards', easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
  flare.animate([{ opacity: 0 }, { opacity: 0.8, offset: 0.25 }, { opacity: 0, transform: 'scaleY(1.7)' }], { duration: 1200, delay: 380, easing: 'ease-out' });
}

function buildToday(view) {
  view.innerHTML = `<div class="top">
      <div class="light" aria-hidden="true"><i class="sun" style="background-image:${SUNLIGHT}"></i><i class="sun" style="background-image:${SUNLIGHT}"></i><div class="lines"></div></div>
      <header><h1></h1><p role="status"></p></header><div class="days"></div></div>
    <div class="list"><div class="open"></div><button class="fold" aria-expanded="false" hidden></button><div class="finished"></div></div>`;
  const fold = $(view, '.fold');
  fold.onclick = () => {
    fold.setAttribute('aria-expanded', fold.getAttribute('aria-expanded') === 'false');
    settle(view, true);
  };
  view.onpointerdown = view.onpointerup = () => { if (view.settling) settleSoon(view); };
}

function updateRow(row, h, ctx) {
  const { store, day } = ctx;
  const done = store.done(h, day);
  const note = h.kind === 'amount' && !done ? store.amount(h, day) : store.note(h);
  row.classList.toggle('lit', done);
  const button = $(row, '.log');
  button.setAttribute('aria-label', h.kind === 'check' ? `${h.name}, ${note}` : ctx.logLabel(h));
  if (h.kind === 'check') button.setAttribute('aria-pressed', done);
  else $(row, '.lamp').innerHTML = icon(done ? 'check' : 'plus');
  $(row, 'small').textContent = note;
}

export const spectrum = {
  id: 'spectrum',
  palette,

  today(view, ctx) {
    const { store, day } = ctx;
    if (!store.habits.length) return showEmpty(view, ctx, 'Today');
    if (!$(view, '.top')) buildToday(view);

    const list = byHue(store.dueOn(day));
    const { name, left, text } = title(ctx);
    $(view, 'h1').textContent = name;
    $(view, 'header p').textContent = list.length ? text : 'Nothing to do';

    const days = $(view, '.days');
    const choosing = days.contains(document.activeElement);
    days.innerHTML = strip(ctx, (...of) => dayPicture(ctx, ...of));
    if (choosing) $(days, '[aria-pressed=true]').focus();

    const lines = $(view, '.lines');
    const habits = byHue(store.habits);
    keyed(lines, habits.map((h) => h.id), () => buildLines(lines, habits, ctx));
    habits.forEach((h, i) => {
      const line = lines.children[i];
      line.style.setProperty('--s', store.share(h, day));
      line.classList.toggle('lit', store.done(h, day));
      line.classList.toggle('off', !list.includes(h));
    });

    const rebuilt = keyed($(view, '.list'), [day, ...list.map((h) => h.id)], () => {
      $(view, '.finished').innerHTML = '';
      $(view, '.open').innerHTML = list.map((h) => rowHtml(h, ctx)).join('');
    });
    let logged = false;
    list.forEach((h, i) => {
      const row = $(view, `.row[data-id=${h.id}]`);
      const value = String(store.value(h, day));
      if (row.dataset.value === value) return;
      if (rebuilt) {
        row.dataset.order = i;
        $(row, '.log').onclick = () => ctx.log(h);
        $(row, '.past').onclick = () => ctx.openHistory(h);
      }
      row.dataset.value = value;
      updateRow(row, h, ctx);
      logged = true;
    });
    if (rebuilt) settle(view, false);
    else if (logged) settleSoon(view);

    const light = $(view, '.light');
    const full = list.length > 0 && left === 0;
    if (full && logged && !rebuilt && !light.matches('.full')) burst(light);
    light.classList.toggle('full', full);

    if (list.includes(ctx.added)) {
      const row = $(view, `.row[data-id=${ctx.added.id}]`);
      ctx.added = undefined;
      requestAnimationFrame(() => row.scrollIntoView({ block: 'nearest' }));
    }
  },

  progress(view, ctx) {
    const { store } = ctx;
    const habits = byHue(store.habits);
    if (!habits.length) return showEmpty(view, ctx, 'Progress');
    const days = Array.from({ length: DAYS }, (_, i) => shift(TODAY, -i));
    const counts = days.map((d) => ({ due: store.dueOn(d).length, left: store.left(d) }));
    const full = counts.map(({ due, left }) => due > 0 && left === 0);
    const total = full.filter(Boolean).length;
    const dateOf = (d, i) => (i === 0 ? 'Today' : i > 1 && toDate(d).getDay() === 1 ? format(d, { day: 'numeric', month: 'short' }) : '');
    view.innerHTML = `<header><h1>Progress</h1><p>${total ? `${total} full ${total === 1 ? 'day' : 'days'} in four weeks` : 'Last four weeks'}</p></header>
      <div class="gram">${days.map((d, i) => `<button class="day" data-day="${d}" style="height:${DAY_HEIGHT}px" aria-label="${esc(longDate(d))}, ${counts[i].due - counts[i].left} of ${counts[i].due} done"><span>${esc(dateOf(d, i))}</span>${full[i] && habits.length > 1 ? icon('check') : ''}</button>`).join('')}</div>
      <header><h2>Habits</h2><p>Last 30 days</p></header>
      ${habits.map((h) => `<button class="total" data-id="${h.id}" style="${ctx.color(h)}" aria-label="History of ${esc(h.name)}, ${store.recent(h)} of 30 days"><i></i><strong>${esc(h.name)}</strong><small>${store.recent(h)}</small></button>`).join('')}`;
    $(view, '.gram').append(spectrogram(habits.map((h) => ({ hue: h.hue, shares: days.map((d) => store.share(h, d)) })), full, DAY_HEIGHT));
    for (const h of habits) $(view, `[data-id=${h.id}]`).onclick = () => ctx.openHistory(h);
  },
};

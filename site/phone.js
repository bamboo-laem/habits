// The flow around the design: two tabs, sheets, logging and undo. The design supplies the two screens.
import { ICONS } from './icons.js';
import { createStore, dayName, format, number, shift, TODAY } from './store.js';

export const icon = (name) => ICONS[name] ?? ICONS.other;
export const esc = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const $ = (root, selector) => root.querySelector(selector);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
export const calm = () => reduced.matches;

export function mountPhone(root, design, count) {
  const store = createStore(count);
  const { palette } = design;
  root.className = `phone ${design.id}`;
  root.innerHTML = `
    <div class="screens">
      <section class="view today" aria-label="Today"></section>
      <section class="view progress" aria-label="Progress" hidden></section>
      <div class="bar">
        <nav aria-label="Screens">
          <button data-tab="today" aria-current="page">${icon('today')}Today</button>
          <button data-tab="progress">${icon('progress')}Progress</button>
        </nav>
        <button class="add" aria-label="Add a habit">${icon('plus')}</button>
      </div>
      <div class="toast" role="status"></div>
    </div>
    <div class="layer" hidden><div class="scrim"></div><div class="sheet" role="dialog" aria-modal="true"></div></div>`;
  const screens = $(root, '.screens');
  const views = { today: $(root, '.today'), progress: $(root, '.progress') };

  const ctx = {
    root, store, day: TODAY,
    /** Sets --c (color) and --on (text on it). A hue between two palette colors blends them. */
    color(h) {
      const [a, b] = [palette[Math.floor(h.hue)], palette[Math.ceil(h.hue)]];
      return `--c:${a === b ? a[0] : `color-mix(in oklab, ${a[0]}, ${b[0]})`};--on:${a[1]}`;
    },
    setDay(day) { ctx.day = day; draw(); },
    /** One tap: tick or untick, or add a step. A full amount opens its sheet so a tap cannot overshoot. */
    log(h) {
      const { day } = ctx;
      if (h.kind === 'amount' && store.done(h, day)) return openAmount(h);
      store.set(h, day, h.kind === 'amount' ? Math.min(h.target, store.value(h, day) + h.step) : store.done(h, day) ? 0 : 1);
    },
    openAmount, openHistory, toast, show,
    logLabel: (h) => (h.kind === 'check' ? h.name : `${h.name}, ${store.amount(h, ctx.day)}. ${store.done(h, ctx.day) ? 'Change amount' : `Add ${number(h.step)}`}`),
  };

  function draw() {
    design.today(views.today, ctx);
    if (!views.progress.hidden) design.progress(views.progress, ctx);
  }

  function show(tab) {
    for (const name of ['today', 'progress']) {
      views[name].hidden = name !== tab;
      if (name === tab) $(root, `[data-tab=${name}]`).setAttribute('aria-current', 'page');
      else $(root, `[data-tab=${name}]`).removeAttribute('aria-current');
    }
    root.dataset.tab = tab;
    draw();
    views[tab].scrollTop = 0;
  }
  root.addEventListener('click', (e) => {
    const tab = e.target.closest('nav [data-tab]');
    if (tab) show(tab.dataset.tab);
    const day = e.target.closest('[data-day]');
    if (day) { ctx.day = day.dataset.day; show('today'); }
  });
  $(root, '.add').onclick = openAdd;

  let toastTimer;
  function toast(text, undo) {
    const box = $(root, '.toast');
    box.innerHTML = `<p>${esc(text)}${undo ? '<button>Undo</button>' : ''}</p>`;
    if (undo) $(box, 'button').onclick = () => { undo(); box.innerHTML = ''; };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { box.innerHTML = ''; }, 5000);
  }

  // Sheets
  const layer = $(root, '.layer');
  const sheet = $(root, '.sheet');
  let opener;
  let closing;
  function open(title, body, wire, style = '') {
    clearTimeout(closing);
    opener ??= document.activeElement;
    sheet.style.cssText = style;
    sheet.innerHTML = `<header><i></i><h2 tabindex="-1">${esc(title)}</h2><button class="x" aria-label="Close">${icon('close')}</button></header><div class="body">${body}</div>`;
    sheet.setAttribute('aria-label', title);
    layer.hidden = false;
    screens.inert = true;
    layer.offsetWidth; // starts the transition from the closed position
    layer.classList.add('open');
    $(sheet, '.x').onclick = close;
    drag($(sheet, 'header'));
    wire(sheet);
    if (!sheet.contains(document.activeElement)) $(sheet, 'h2').focus({ preventScroll: true });
  }
  function close() {
    layer.classList.remove('open');
    sheet.style.transform = '';
    screens.inert = false;
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    opener = undefined;
    closing = setTimeout(() => { layer.hidden = true; }, calm() ? 0 : 260);
  }
  $(root, '.scrim').onclick = close;
  layer.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

  function drag(handle) {
    handle.onpointerdown = (e) => {
      if (e.target.closest('button')) return;
      const from = e.clientY;
      const began = e.timeStamp;
      let moved = 0;
      handle.setPointerCapture(e.pointerId);
      sheet.classList.add('held');
      handle.onpointermove = (m) => {
        moved = m.clientY - from;
        sheet.style.transform = `translateY(${moved > 0 ? moved : moved / 6}px)`;
      };
      handle.onpointerup = handle.onpointercancel = (u) => {
        handle.onpointermove = handle.onpointerup = handle.onpointercancel = null;
        sheet.classList.remove('held');
        if (moved > 110 || moved / (u.timeStamp - began) > 0.5) close();
        else sheet.style.transform = '';
      };
    };
  }

  function openAmount(h) {
    const { day } = ctx;
    open(h.name, `
      <p class="lead">${day === TODAY ? 'Today' : esc(format(day, { weekday: 'long', day: 'numeric', month: 'long' }))}</p>
      <div class="count">
        <button data-by="-1" aria-label="Take away ${number(h.step)}">${icon('minus')}</button>
        <label><input id="${design.id}-amount" inputmode="decimal" aria-label="Amount in ${esc(h.unit)}"><span></span></label>
        <button data-by="1" aria-label="Add ${number(h.step)}">${icon('plus')}</button>
      </div>
      <div class="fill"><i></i></div>
      <button class="main">Done</button>`, (el) => {
      const input = $(el, 'input');
      const paint = (typing) => {
        if (!typing) input.value = store.value(h, day);
        $(el, '.count span').textContent = `of ${number(h.target)} ${h.unit}`;
        $(el, '.fill i').style.transform = `scaleX(${store.share(h, day)})`;
      };
      el.querySelectorAll('[data-by]').forEach((b) => { b.onclick = () => { store.set(h, day, Math.max(0, store.value(h, day) + b.dataset.by * h.step)); paint(); }; });
      input.onfocus = () => input.select();
      input.oninput = () => { const n = Number(input.value.replace(',', '.')); if (n >= 0) { store.set(h, day, n); paint(true); } };
      input.onkeydown = (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault(); // otherwise the same press also clicks the button that regains focus
        close();
      };
      $(el, '.main').onclick = close;
      paint();
    }, ctx.color(h));
  }

  function openHistory(h) {
    const run = store.run(h);
    open(h.name, `
      <p class="lead">${esc(store.note(h))}</p>
      ${dots(store, h, 20)}
      <p class="range"><span>${esc(format(shift(TODAY, -133), { month: 'long' }))}</span><span>Today</span></p>
      <dl><div><dt>Last 30 days</dt><dd>${store.recent(h)} days done</dd></div>${!h.perWeek && run > 1 ? `<div><dt>Right now</dt><dd>${run} in a row</dd></div>` : ''}</dl>
      <button class="danger">${icon('trash')}Delete habit</button>`, (el) => {
      $(el, '.danger').onclick = () => { const undo = store.remove(h); close(); toast(`${h.name} deleted`, undo); };
    }, ctx.color(h));
  }

  const IDEAS = [['Stretch', 'stretch'], ['Journal', 'journal'], ['Floss', 'floss'], ['Walk the dog', 'dog'], ['No phone in bed', 'phone']];
  function openAdd() {
    const id = design.id;
    open('New habit', `
      <form>
        <label class="field" for="${id}-name">What do you want to do?</label>
        <input id="${id}-name" class="text" maxlength="40" autocomplete="off" enterkeyhint="done" aria-describedby="${id}-error">
        <p class="error" id="${id}-error" role="alert"></p>
        <div class="ideas">${IDEAS.map(([name, i]) => `<button type="button" data-icon="${i}">${icon(i)}${name}</button>`).join('')}</div>
        <fieldset><legend>How often?</legend>
          <div class="choice"><button type="button" data-week="0" aria-pressed="true">Every day</button><button type="button" data-week="3" aria-pressed="false">Some days</button></div>
          <div class="times" hidden><button type="button" data-t="-1" aria-label="Fewer">${icon('minus')}</button><output>3 times a week</output><button type="button" data-t="1" aria-label="More">${icon('plus')}</button></div>
        </fieldset>
        <details><summary>Count an amount</summary>
          <div class="pair"><label for="${id}-target">Goal<input id="${id}-target" class="text" inputmode="decimal" placeholder="20"></label><label for="${id}-unit">Of what?<input id="${id}-unit" class="text" placeholder="pages" autocapitalize="none" maxlength="12"></label></div>
        </details>
        <button class="main">Add habit</button>
      </form>`, (el) => {
      let perWeek = 0;
      let picked = 'other';
      const name = $(el, `#${id}-name`);
      const setWeek = (n) => {
        perWeek = n;
        el.querySelectorAll('[data-week]').forEach((b) => b.setAttribute('aria-pressed', (b.dataset.week === '0') === (n === 0)));
        $(el, '.times').hidden = n === 0;
        $(el, 'output').textContent = n === 1 ? 'Once a week' : `${n} times a week`;
      };
      el.querySelectorAll('.ideas button').forEach((b) => { b.onclick = () => { name.value = b.textContent; picked = b.dataset.icon; }; });
      el.querySelectorAll('[data-week]').forEach((b) => { b.onclick = () => setWeek(Number(b.dataset.week)); });
      el.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => setWeek(Math.min(6, Math.max(1, perWeek + Number(b.dataset.t)))); });
      name.oninput = () => { picked = 'other'; $(el, '.error').textContent = ''; };
      $(el, 'form').onsubmit = (e) => {
        e.preventDefault();
        if (!name.value.trim()) { $(el, '.error').textContent = 'Give it a name first.'; name.focus(); return; }
        const target = Number($(el, `#${id}-target`).value.replace(',', '.'));
        const amount = $(el, 'details').open && target > 0;
        const h = store.add({ name: name.value.trim(), icon: picked, perWeek, ...(amount ? { kind: 'amount', target, step: Math.max(1, Math.round(target / 8)), unit: $(el, `#${id}-unit`).value.trim() } : {}) });
        ctx.day = TODAY;
        ctx.added = h;
        close();
        show('today');
        toast(`${h.name} added`, () => store.remove(h));
      };
    });
  }

  store.subscribe(draw);
  show('today');
}

/** Seven days to tap. The design draws its own picture of a day. */
export function strip(ctx, picture) {
  const last = ctx.day < shift(TODAY, -6) ? shift(ctx.day, 3) : TODAY;
  return `<div class="strip" role="group" aria-label="Choose a day">${Array.from({ length: 7 }, (_, i) => shift(last, i - 6)).map((day) => {
    const due = ctx.store.dueOn(day);
    const done = due.filter((h) => ctx.store.done(h, day)).length;
    return `<button data-day="${day}" aria-pressed="${day === ctx.day}" aria-label="${esc(format(day, { weekday: 'long', day: 'numeric', month: 'long' }))}, ${done} of ${due.length} done">
      <span>${day === TODAY ? 'Today' : esc(format(day, { weekday: 'short' }))}</span>${picture(day, due, done)}</button>`;
  }).join('')}</div>`;
}

export const title = (ctx) => {
  const left = ctx.store.left(ctx.day);
  return { name: dayName(ctx.day), left, text: left === 0 ? 'All done' : `${left} to go` };
};

/** Weeks across, weekdays down. */
export function dots(store, h, weeks) {
  const offset = (new Date().getDay() + 6) % 7;
  const cells = Array.from({ length: (weeks - 1) * 7 + offset + 1 }, (_, i) => {
    const day = shift(TODAY, i - (weeks - 1) * 7 - offset);
    const share = store.share(h, day);
    return `<i style="--s:${share === 1 ? 1 : share * 0.6}"></i>`;
  });
  return `<div class="dots" style="--weeks:${weeks}" role="img" aria-label="${store.recent(h)} of the last 30 days done">${cells.join('')}</div>`;
}

/** Rebuilds a list only when its habits change, so that later updates can animate. */
export function keyed(el, ids, build) {
  const now = ids.join();
  if (el.dataset.ids === now) return false;
  el.dataset.ids = now;
  build();
  return true;
}

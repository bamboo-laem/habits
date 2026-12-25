import { settingsStore } from '../../data/settingsStore';
import { finale, opening, OPENING_LEAD, tick, untick } from './glow';
import { makeNoises, openStudio, withFader, type Noises, type Studio } from './synth';

interface Player { context: AudioContext; studio: Studio }

/** A sound that is later than this, in seconds, no longer belongs to what is seen. */
const LATE = 0.4;
/** After this much silence the phone's sound may rest. */
const REST_MS = 15_000;
/** A phone sometimes never answers when its sound is asked to go on. Then a new start helps. */
const STUCK_MS = 1000;

let player: Player | null = null;
let noises: Noises | null = null;
let askedToRun = 0;
let rest: ReturnType<typeof setTimeout> | undefined;
/** Stops the great moment that is playing. The ticks are over before anyone could want that. */
let hush: () => void = () => undefined;

function open(): Player {
  // Plays along with the user's music, and keeps to the silent switch. Only Safari has this.
  const { audioSession } = navigator as { audioSession?: { type: string } };
  if (audioSession) audioSession.type = 'ambient';
  const context = new AudioContext();
  if (noises?.hiss.sampleRate !== context.sampleRate) noises = makeNoises(context);
  return { context, studio: openStudio(context, noises) };
}

function close() {
  clearTimeout(rest);
  void player?.context.close().catch(() => undefined);
  player = null;
  askedToRun = 0;
}

/** Resolves once sound can be heard. Before the first tap it may never do so. */
async function wake(): Promise<Player> {
  const isStuck = player && player.context.state !== 'running' && askedToRun > 0 && performance.now() - askedToRun > STUCK_MS;
  if (isStuck) close();
  const awake = (player ??= open());
  const { context } = awake;
  clearTimeout(rest);
  rest = setTimeout(() => void context.suspend().catch(() => undefined), REST_MS);
  if (context.state !== 'running') {
    askedToRun ||= performance.now();
    await context.resume();
  }
  askedToRun = 0;
  return awake;
}

/** Sound is an extra: it plays right away or not at all, and never gets in the way. Late notes are told how late. */
async function play(sound: (studio: Studio, at: number, late: number) => void, latest = LATE) {
  if (!settingsStore.get().sound) return;
  const asked = performance.now();
  try {
    const { context, studio } = await wake();
    const late = (performance.now() - asked) / 1000;
    if (late < latest && context === player?.context) sound(studio, context.currentTime, late);
  } catch {
    // This device has no sound.
  }
}

/** Plays something long, which can be stopped. */
function playGreat(sound: (studio: Studio, at: number) => void, latest?: number) {
  let isStopped = false;
  const stop = () => { isStopped = true; };
  hush();
  hush = stop;
  void play((whole, at, late) => {
    if (isStopped) return;
    const { studio, fadeOut } = withFader(whole);
    hush = fadeOut;
    // The opening keeps time with its picture, which did not wait.
    sound(studio, latest ? at - late : at);
  }, latest);
}

export const playTick = (step: number) => void play((studio, at) => tick(studio, at, step));
export const playUntick = () => { hush(); void play(untick); };
export const playFinale = () => playGreat(finale);
/** Heard only where sound is allowed before the first tap. Returns what stops it. */
export function playOpening() {
  playGreat(opening, OPENING_LEAD);
  return () => hush();
}

/** A phone lets sound begin only during a tap, but a tick is heard once it is saved. So each tap gets it ready. */
export function prepareSound() {
  const ready = () => { if (settingsStore.get().sound) void wake().catch(() => undefined); };
  for (const type of ['touchend', 'click']) document.addEventListener(type, ready, { capture: true, passive: true });
  // Sound that was put away with the app does not always come back, so it starts anew.
  document.addEventListener('visibilitychange', () => { if (document.hidden) close(); });
  settingsStore.subscribe(() => { if (!settingsStore.get().sound) close(); });
}

import { place } from './lines';

/** The light spreads in this many steps, each fading in over the one before. */
export const STAGES = 8;
const COLUMNS = 96;

const smooth = (t: number) => t * t * (3 - 2 * t);
const between0And1 = (value: number) => Math.max(0, Math.min(1, value));

/** How strongly each step shows in each column, 0 to 1: first around the line it starts from, then around the others. */
export function spreadOf(waves: readonly number[], from: number): number[][] {
  const columns = Array.from({ length: COLUMNS }, (_, x) => {
    const at = x / (COLUMNS - 1);
    return { near: Math.min(...waves.map((wave) => Math.abs(at - place(wave)))), far: Math.abs(at - place(from)) };
  });
  const widest = Math.max(...columns.map(({ near }) => near));
  const farthest = Math.max(...columns.map(({ far }) => far));
  const times = columns.map(({ near, far }) => 0.6 * (near / widest) + 0.4 * (far / farthest));
  const latest = Math.max(...times);
  const reached = (time: number, stage: number) => smooth(between0And1(((stage / STAGES) * 1.35 - time / latest) / 0.42));

  return Array.from({ length: STAGES }, (_, stage) => times.map((time) => {
    const now = reached(time, stage + 1);
    const before = reached(time, stage);
    // Only what this step adds: a mean of how strong light adds up and how faint light does.
    return ((now - before) + (before > 0.999 ? 0 : 1 - (1 - now) / (1 - before))) / 2;
  }));
}

const toMask = (strengths: readonly number[]) =>
  `linear-gradient(90deg, ${strengths.map((strength) => `rgb(0 0 0 / ${strength.toFixed(3)})`).join()})`;

interface Scene {
  /** The whole spectrum, as it stays. */
  sun: HTMLElement;
  /** The same once more, for a short glow at the end. */
  flare: HTMLElement;
  /** Empty. Holds the steps while it plays. */
  stages: HTMLElement;
  /** The burning lines, with where they are. */
  lines: readonly { wave: number; blaze: Element }[];
  /** The wave of the line it starts from. */
  from: number;
  image: string;
  stageClass: string;
}

/** Light grows out of each line, starting at one, until they all touch. Returns what stops it. */
export function playJoining({ sun, flare, stages, lines, from, image, stageClass }: Scene, { wait = 0, pace = 1 } = {}): () => void {
  const [start, step, fade] = [180 * pace, 120 * pace, 330 * pace];
  const end = start + step * STAGES + fade + 420 * pace;
  const timing = { delay: wait, fill: 'backwards' } as const;
  const waves = lines.map(({ wave }) => wave);

  stages.replaceChildren(...spreadOf(waves, from).map((strengths) => {
    const stage = document.createElement('i');
    stage.className = stageClass;
    stage.style.backgroundImage = image;
    const mask = toMask(strengths);
    stage.style.setProperty('-webkit-mask-image', mask);
    stage.style.setProperty('mask-image', mask);
    return stage;
  }));
  const playing = [...stages.children].map((stage, i) => {
    const begins = start + step * i;
    return stage.animate([
      { opacity: 0 }, { opacity: 0, offset: begins / end, easing: 'ease-in-out' }, { opacity: 1, offset: (begins + fade) / end },
      { opacity: 1, offset: 1 - (380 * pace) / end, easing: 'ease-in-out' }, { opacity: 0 },
    ], { ...timing, duration: end });
  });
  playing.push(sun.animate(
    [{ opacity: 0 }, { opacity: 0, offset: 0.6, easing: 'ease-in-out' }, { opacity: 1 }], { ...timing, duration: end - 160 * pace },
  ));
  const reach = Math.max(...waves.map((wave) => Math.abs(wave - from)), 0.01);
  for (const { wave, blaze } of lines) {
    playing.push(blaze.animate([{ transform: 'none' }, { transform: 'scaleX(1.55)', offset: 0.35, easing: 'ease-in-out' }, { transform: 'none' }], {
      duration: 1000 * pace, delay: wait + (160 + 430 * (Math.abs(wave - from) / reach)) * pace, easing: 'ease-out',
    }));
  }
  playing.push(flare.animate(
    [{ opacity: 0, transform: 'none' }, { opacity: 0.4, transform: 'scaleY(1.25)', offset: 0.4 }, { opacity: 0, transform: 'scaleY(1.6)' }],
    { duration: 1100 * pace, delay: wait + 820 * pace, easing: 'ease-in-out' },
  ));

  const stop = () => {
    playing.forEach((animation) => animation.cancel());
    stages.replaceChildren();
  };
  // Eight pictures are only worth their memory while they are seen.
  playing[0]!.addEventListener('finish', () => stages.replaceChildren());
  return stop;
}

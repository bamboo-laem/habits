import { rush, tone, type Studio } from './synth';

/** Steps of a scale in which no two notes sound wrong together. In half tones from the A above middle C. */
const CLIMB = [-5, -3, -1, 2, 4, 7, 9, 11];
/** The note of the tick that finishes the day. */
export const LAST_STEP = 5;
const CHORD = [-12, -5, 0, 4, 11, 14];
const pitchOf = (halfTones: number) => 440 * 2 ** (halfTones / 12);

interface Note { gain?: number; pan?: number; /** From a plain tick, 0, to one of the great moments, 1. */ grand?: number }

/** Two close tones that shimmer, with a small glint on top. */
function glow(studio: Studio, at: number, halfTones: number, { gain = 1, pan = 0, grand = 0 }: Note = {}) {
  const pitch = pitchOf(halfTones);
  const decay = 0.26 + 0.12 * grand;
  const echo = 0.32 + 0.43 * grand;
  for (const side of [-1, 1]) {
    tone(studio, at, { pitch: pitch * (1 + side * 0.0022), from: pitch * 0.97, gain: 0.17 * gain, attack: 0.01, decay, pan: pan + side * 0.35, echo });
  }
  tone(studio, at, { pitch: pitch * 2, edge: 0.9, gain: 0.085 * gain, decay: Math.min(0.12, decay / 2), pan, echo });
}

/** The chord that everything leads to. */
function arrive(studio: Studio, at: number) {
  CHORD.forEach((halfTones, i) => {
    for (const side of [-1, 1]) {
      tone(studio, at, { pitch: pitchOf(halfTones) * (1 + side * 0.002), type: 'triangle', cut: 2300, gain: 0.075, attack: 0.05, decay: 1.7, pan: side * (0.2 + i * 0.13), echo: 0.75 });
    }
  });
  glow(studio, at + 0.24, 19, { gain: 0.5, pan: -0.3, grand: 1 });
  glow(studio, at + 0.4, 23, { gain: 0.35, pan: 0.3, grand: 1 });
  tone(studio, at, { pitch: 55, from: 130, slide: 0.05, gain: 0.34, decay: 0.6 });
}

/** One habit done. `step` is how far up the scale, 0 to LAST_STEP. */
export const tick = (studio: Studio, at: number, step: number) => glow(studio, at, CLIMB[step]!);

/** A tick taken back. */
export const untick = (studio: Studio, at: number) =>
  tone(studio, at, { pitch: pitchOf(-10), from: pitchOf(-3), slide: 0.08, gain: 0.24, attack: 0.006, decay: 0.156, echo: 0.192 });

/** Everything done. It arrives as the lines have joined, see joining.ts. */
export function finale(studio: Studio, at: number) {
  tick(studio, at, LAST_STEP);
  rush(studio, at + 0.25, { attack: 0.92, gain: 0.04 });
  CLIMB.forEach((halfTones, i) =>
    glow(studio, at + 0.3 + 0.88 * (i / 8) ** 0.8, halfTones, { gain: 0.22 + i * 0.045, pan: (i % 2 ? 1 : -1) * 0.09 * i, grand: (i + 1) / 8 }));
  arrive(studio, at + 1.24);
}

/** When the first note of the opening is heard. */
export const OPENING_LEAD = 0.35;

/** A note for each line of the opening, and the arrival as they have joined. */
export function opening(studio: Studio, at: number) {
  CLIMB.forEach((halfTones, i) => glow(studio, at + OPENING_LEAD + i * 0.09, halfTones, { gain: 0.2 + i * 0.03, pan: -0.8 + i * 0.23, grand: 1 }));
  rush(studio, at + 1.2, { attack: 1.18, gain: 0.05 });
  tone(studio, at + 1.15, { pitch: pitchOf(-12), from: pitchOf(-24), slide: 1.2, type: 'triangle', cut: 900, gain: 0.2, attack: 1.15, decay: 0.12 });
  arrive(studio, at + 2.42);
}

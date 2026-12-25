/** What every sound is made with. The noises are kept, because making them takes a moment. */
export interface Studio {
  context: BaseAudioContext;
  /** What is heard as it is. */
  dry: AudioNode;
  /** What is also heard as an echo. */
  echo: AudioNode;
  hiss: AudioBuffer;
}

export interface Noises { room: AudioBuffer; hiss: AudioBuffer }

/** The same noise every time, so that a sound never changes. */
function noise(seed: number) {
  let last = seed;
  return () => ((last = (last * 16807) % 2147483647) / 2147483647) * 2 - 1;
}

export function makeNoises(context: BaseAudioContext): Noises {
  const rate = context.sampleRate;
  const length = Math.floor(rate * 2.6);
  const room = context.createBuffer(2, length, rate);
  const next = noise(5);
  for (const channel of [0, 1]) {
    const samples = room.getChannelData(channel);
    let soft = 0;
    // An echo that gets darker as it fades, and starts gently.
    for (let i = 0; i < length; i++) {
      const at = i / length;
      soft += (next() - soft) * (0.42 - 0.34 * at);
      samples[i] = soft * (1 - at) ** 3 * Math.min(1, i / 1800);
    }
  }
  const hiss = context.createBuffer(1, rate * 3, rate);
  const nextHiss = noise(11);
  hiss.getChannelData(0).forEach((_, i, samples) => { samples[i] = nextHiss(); });
  return { room, hiss };
}

/** Three quick repeats, left and right, and a large quiet room behind them. */
const REPEATS = [{ after: 0.115, gain: 0.3, pan: -0.7 }, { after: 0.23, gain: 0.14, pan: 0.7 }, { after: 0.345, gain: 0.06, pan: -0.4 }];

export function openStudio(context: BaseAudioContext, { room, hiss }: Noises): Studio {
  const gain = (value: number) => new GainNode(context, { gain: value });
  // Keeps many notes at once from distorting.
  const out = new DynamicsCompressorNode(context, { threshold: -10, ratio: 5, attack: 0.002, release: 0.12 });
  out.connect(gain(1.15)).connect(context.destination);
  const dry = gain(1);
  dry.connect(out);
  const echo = gain(1);
  const soft = new BiquadFilterNode(context, { type: 'lowpass', frequency: 3800 });
  echo.connect(soft);
  for (const { after, gain: strength, pan } of REPEATS) {
    soft.connect(new DelayNode(context, { delayTime: after })).connect(gain(strength)).connect(new StereoPannerNode(context, { pan })).connect(out);
  }
  echo.connect(new DelayNode(context, { delayTime: 0.028 })).connect(new BiquadFilterNode(context, { type: 'highpass', frequency: 260 }))
    .connect(new ConvolverNode(context, { buffer: room })).connect(gain(1.5)).connect(out);
  return { context, dry, echo, hiss };
}

/** The studio through a fader of its own, so that one sound can be stopped. */
export function withFader(studio: Studio): { studio: Studio; fadeOut: () => void } {
  const { context } = studio;
  const dry = new GainNode(context);
  const echo = new GainNode(context);
  dry.connect(studio.dry);
  echo.connect(studio.echo);
  return {
    studio: { ...studio, dry, echo },
    fadeOut: () => [dry, echo].forEach(({ gain }) => gain.setTargetAtTime(0, context.currentTime, 0.05)),
  };
}

interface Shape { gain: number; attack?: number; decay: number; pan?: number; echo?: number }

/** Lets a source swell and fade, and sends it out. */
function play({ context, dry, echo: room }: Studio, at: number, source: AudioScheduledSourceNode, last: AudioNode, { gain, attack = 0.002, decay, pan = 0, echo = 0 }: Shape) {
  const fader = new GainNode(context, { gain: 0 });
  fader.gain.setValueAtTime(0.0001, at);
  fader.gain.exponentialRampToValueAtTime(gain, at + attack);
  fader.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  const placed = last.connect(fader).connect(new StereoPannerNode(context, { pan: Math.max(-1, Math.min(1, pan)) }));
  placed.connect(dry);
  if (echo > 0) placed.connect(new GainNode(context, { gain: echo })).connect(room);
  source.start(at);
  source.stop(at + attack + decay + 0.03);
}

interface Tone extends Shape {
  pitch: number;
  /** The pitch it slides in from, and how long that takes. */
  from?: number;
  slide?: number;
  type?: 'sine' | 'triangle';
  /** Takes off what is above this pitch. */
  cut?: number;
  /** A short digital edge at the start. */
  edge?: number;
}

export function tone(studio: Studio, at: number, { pitch, from = pitch, slide = 0.03, type = 'sine', cut, edge, ...shape }: Tone) {
  const { context } = studio;
  const source = new OscillatorNode(context, { type });
  source.frequency.setValueAtTime(from, at);
  if (from !== pitch) source.frequency.exponentialRampToValueAtTime(pitch, at + slide);
  if (edge) {
    const wobble = new OscillatorNode(context, { frequency: pitch * 3 });
    const depth = new GainNode(context);
    depth.gain.setValueAtTime(pitch * edge, at);
    depth.gain.exponentialRampToValueAtTime(0.5, at + shape.decay * 0.5);
    wobble.connect(depth).connect(source.frequency);
    wobble.start(at);
    wobble.stop(at + shape.decay + 0.1);
  }
  play(studio, at, source, cut ? source.connect(new BiquadFilterNode(context, { type: 'lowpass', frequency: cut })) : source, shape);
}

/** Air that brightens as it swells. */
export function rush(studio: Studio, at: number, { attack, gain }: { attack: number; gain: number }) {
  const decay = 0.06;
  const source = new AudioBufferSourceNode(studio.context, { buffer: studio.hiss });
  const filter = new BiquadFilterNode(studio.context, { type: 'bandpass', Q: 0.9 });
  filter.frequency.setValueAtTime(350, at);
  filter.frequency.exponentialRampToValueAtTime(5200, at + attack + decay * 0.3);
  play(studio, at, source, source.connect(filter), { attack, decay, gain });
}

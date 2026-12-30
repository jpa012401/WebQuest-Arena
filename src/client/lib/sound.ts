const KEY = 'webquest_sound_enabled';

type Tone = {
  type: OscillatorType;
  /** Frequencies in Hz, each with the second it starts at. */
  notes: [frequency: number, at: number][];
  start?: number;
  length: number;
  volume: number;
  /** Slides from the first note to the second instead of jumping. */
  slide?: boolean;
  /** Seconds at full volume before it fades. */
  hold?: number;
};

let context: AudioContext | null = null;
let enabled = true;
try {
  enabled = localStorage.getItem(KEY) !== 'false';
} catch {
  // Storage is blocked, so sound starts on.
}

function play(...tones: Tone[]) {
  if (!enabled || !context) return;
  for (const { type, notes, start = 0, length, volume, slide = false, hold = 0 } of tones) {
    const from = context.currentTime + start;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    notes.forEach(([frequency, at], i) => {
      if (slide && i > 0) oscillator.frequency.exponentialRampToValueAtTime(frequency, from + at);
      else oscillator.frequency.setValueAtTime(frequency, from + at);
    });
    gain.gain.setValueAtTime(volume, from);
    gain.gain.setValueAtTime(volume, from + hold);
    gain.gain.exponentialRampToValueAtTime(0.001, from + length);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(from);
    oscillator.stop(from + length);
  }
}

const melody = (type: OscillatorType, volume: number, notes: [frequency: number, start: number, length: number][]) =>
  notes.map(([frequency, start, length]): Tone => ({
    type,
    notes: [[frequency, 0]],
    start,
    length,
    volume,
    hold: length - 0.05,
  }));

export const sound = {
  /** Browsers allow sound only after a tap or a key press. */
  unlock: (): void => {
    try {
      context ??= new AudioContext();
      void context.resume();
    } catch {
      // No Web Audio, so the game stays silent.
    }
  },
  isEnabled: () => enabled,
  toggle(): boolean {
    enabled = !enabled;
    try {
      localStorage.setItem(KEY, String(enabled));
    } catch {
      // Lasts for this visit only.
    }
    return enabled;
  },

  correct() {
    const rise = (octave: number): Tone => ({
      type: 'square',
      notes: [
        [523.25 * octave, 0],
        [659.25 * octave, 0.1],
        [783.99 * octave, 0.2],
      ],
      length: 0.3,
      volume: 0.15,
    });
    play(rise(1), rise(2));
  },
  wrong: () => play({ type: 'sawtooth', notes: [[300, 0], [100, 0.3]], slide: true, length: 0.3, volume: 0.12 }),
  levelUp: () =>
    play(
      ...melody('square', 0.15, [
        [392, 0, 0.12],
        [523.25, 0.1, 0.12],
        [659.25, 0.2, 0.12],
        [783.99, 0.3, 0.12],
        [1046.5, 0.45, 0.3],
      ]),
    ),
  badge: () =>
    play(
      ...[880, 1108.73, 1318.51, 1760].map((frequency, i): Tone => ({
        type: 'triangle',
        notes: [[frequency, 0]],
        start: i * 0.08,
        length: 0.4,
        volume: 0.12,
      })),
      { type: 'sine', notes: [[2000, 0], [4000, 0.15]], slide: true, start: 0.32, length: 0.15, volume: 0.08 },
    ),
  realmComplete: () =>
    play(
      ...melody('square', 0.12, [
        [523.25, 0, 0.15],
        [523.25, 0.15, 0.15],
        [523.25, 0.3, 0.15],
        [659.25, 0.45, 0.3],
        [587.33, 0.75, 0.15],
        [659.25, 0.9, 0.15],
        [783.99, 1.05, 0.4],
      ]),
    ),
  gameStart: () =>
    play(
      { type: 'sawtooth', notes: [[196, 0], [261.63, 0.2], [329.63, 0.4]], length: 0.7, volume: 0.15, hold: 0.5 },
      { type: 'square', notes: [[392, 0], [523.25, 0.2], [659.25, 0.4]], length: 0.7, volume: 0.15, hold: 0.5 },
    ),
  streak(multiplier: number) {
    const base = 600 + (multiplier - 1) * 200;
    play({ type: 'square', notes: [[base, 0], [base * 1.5, 0.05], [base * 2, 0.1]], length: 0.15, volume: 0.1 });
  },
  timerWarning: () => play({ type: 'square', notes: [[880, 0]], length: 0.1, volume: 0.1, hold: 0.08 }),
  click: () => play({ type: 'square', notes: [[600, 0]], length: 0.05, volume: 0.05 }),
  countdownTick: () => play({ type: 'sine', notes: [[440, 0]], length: 0.15, volume: 0.12 }),
  go: () =>
    play(
      ...[523.25, 659.25, 783.99].map((f): Tone => ({ type: 'square', notes: [[f, 0]], length: 0.4, volume: 0.1 })),
    ),
  questComplete: () =>
    play(
      ...melody('square', 0.12, [
        [392, 0, 0.2],
        [392, 0.2, 0.2],
        [392, 0.4, 0.2],
        [311.13, 0.6, 0.4],
        [349.23, 1, 0.2],
        [349.23, 1.2, 0.2],
        [349.23, 1.4, 0.2],
        [311.13, 1.6, 0.6],
      ]),
      ...melody('triangle', 0.08, [
        [523.25, 0, 0.6],
        [466.16, 0.6, 0.4],
        [523.25, 1, 0.6],
        [466.16, 1.6, 0.6],
      ]),
    ),
};

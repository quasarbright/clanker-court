import type { Syllable, Voice, Vowel } from "./voices";

// Every sound in the game, made in code. Each one is drawn onto an audio graph at a given time, so the
// game, the sound board and the tests all play exactly the same thing.
// The room is wood, so the sounds are too: knocks, taps and wooden bars. Most are a single hit.

type Ctx = BaseAudioContext;

const noises = new WeakMap<Ctx, AudioBuffer>();
function noise(ctx: Ctx): AudioBuffer {
  let b = noises.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = b.getChannelData(0);
    let seed = 1;
    for (let i = 0; i < d.length; i++) d[i] = ((seed = (seed * 16807) % 2147483647) / 1073741823.5) - 1;
    noises.set(ctx, b);
  }
  return b;
}

const rooms = new WeakMap<AudioNode, AudioNode>();
// The courtroom's own short echo, for the loud moments.
function room(ctx: Ctx, out: AudioNode): AudioNode {
  let input = rooms.get(out);
  if (!input) {
    input = ctx.createGain();
    const wet = ctx.createGain(), echo = ctx.createConvolver(), low = ctx.createBiquadFilter();
    const b = ctx.createBuffer(2, Math.round(ctx.sampleRate * 0.55), ctx.sampleRate);
    let seed = 7;
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] = (((seed = (seed * 16807) % 2147483647) / 1073741823.5) - 1) * Math.exp((-7 * i) / d.length);
    }
    echo.buffer = b;
    low.type = "bandpass";
    low.frequency.value = 900;
    low.Q.value = 0.4;
    wet.gain.value = 0.35;
    input.connect(out);
    input.connect(low).connect(echo).connect(wet).connect(out);
    rooms.set(out, input);
  }
  return input;
}

function fade(ctx: Ctx, out: AudioNode, t: number, peak: number, attack: number, decay: number): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(peak * 0.001, t + attack + decay);
  g.gain.setValueAtTime(0, t + attack + decay);
  g.connect(out);
  return g;
}

function tone(ctx: Ctx, out: AudioNode, t: number, hz: number, peak: number, decay: number, attack = 0.001) {
  const o = ctx.createOscillator();
  o.frequency.value = hz;
  o.connect(fade(ctx, out, t, peak, attack, decay));
  o.start(t);
  o.stop(t + attack + decay + 0.02);
}

function hiss(ctx: Ctx, out: AudioNode, t: number, hz: number, q: number, peak: number, attack: number, decay: number, to = hz) {
  const n = ctx.createBufferSource(), f = ctx.createBiquadFilter();
  n.buffer = noise(ctx);
  n.loop = true;
  f.type = "bandpass";
  f.frequency.setValueAtTime(hz, t);
  f.frequency.exponentialRampToValueAtTime(to, t + attack + decay);
  f.Q.value = q;
  n.connect(f).connect(fade(ctx, out, t, peak, attack, decay));
  n.start(t, (hz % 97) / 100);
  n.stop(t + attack + decay + 0.02);
}

// A hit on wood: a few tones that die at once, the higher the faster.
function knock(ctx: Ctx, out: AudioNode, t: number, hz: number, peak: number, decay: number) {
  [[1, 1, 1], [2.57, 0.6, 0.55], [4.3, 0.35, 0.35], [6.8, 0.18, 0.2]].forEach(([f, p, d]) => tone(ctx, out, t, hz * f, peak * p, decay * d));
  hiss(ctx, out, t, hz * 6, 0.8, peak * 0.9, 0.001, 0.02);
}

// A wooden bar hit with a soft mallet, for the few notes in the game.
const bar = (ctx: Ctx, out: AudioNode, t: number, hz: number, peak: number, decay = 0.38) => {
  tone(ctx, out, t, hz, peak, decay, 0.003);
  tone(ctx, out, t, hz * 3.93, peak * 0.28, decay * 0.3);
  tone(ctx, out, t, hz * 9.2, peak * 0.08, decay * 0.1);
};
const C5 = 523.25, E5 = 659.25, G5 = 783.99, C6 = 1046.5, EB5 = 622.25, C5_LOW = 392;

export const SOUNDS = {
  // Heard most, so it's the quietest.
  tap: { about: "Any button", play: (c, o, t) => knock(c, o, t, 430, 0.1, 0.04) },
  paper: { about: "Opening the case file or the transcript", play: (c, o, t) => hiss(c, o, t, 2300, 0.7, 0.34, 0.05, 0.13, 4200) },
  ready: { about: "Your case is ready, or your opponent has joined", play: (c, o, t) => { bar(c, o, t, G5, 0.2); bar(c, o, t + 0.11, C6, 0.2); } },
  gavel: { about: "The judge rules", play: (c, o, t) => knock(c, room(c, o), t, 520, 0.42, 0.13) },
  slam: { about: "Objection! A hand comes down on the table", play: (c, o, t) => {
    const r = room(c, o);
    knock(c, r, t, 360, 0.4, 0.11);
    hiss(c, r, t, 1300, 0.6, 0.5, 0.001, 0.07);
  } },
  won: { about: "The jury decides your way", play: (c, o, t) => [C5, E5, G5, C6].forEach((hz, i) => bar(c, o, t + i * 0.1, hz, 0.2, i === 3 ? 0.7 : 0.4)) },
  lost: { about: "The jury decides against you", play: (c, o, t) => [G5, EB5, C5, C5_LOW].forEach((hz, i) => bar(c, o, t + i * 0.16, hz, 0.2, i === 3 ? 0.8 : 0.4)) },
} satisfies Record<string, { about: string; play: (ctx: Ctx, out: AudioNode, t: number) => void }>;
export type SoundName = keyof typeof SOUNDS;

// ---- Voices ----

// Where a mouth in each shape rings. The lowest ones are kept above what a phone's speaker loses.
const MOUTHS: Record<Vowel, [number, number, number]> = {
  a: [760, 1200, 2600], e: [560, 1800, 2550], i: [400, 2150, 2900], o: [580, 950, 2450], u: [420, 860, 2300],
};
const STRENGTH = [1, 0.8, 0.4];
const semitones = (n: number) => 2 ** (n / 12);
const VOICE_LEVEL = 0.2;

// Somebody says these syllables. One voice is one chain of nodes however long the line is, so a full
// page costs a phone next to nothing. Returns a way to cut them off.
export function speak(ctx: Ctx, out: AudioNode, t0: number, said: Syllable[], voice: Voice, loudness = 1): () => void {
  if (!said.length) return () => {};
  const end = t0 + said.at(-1)!.at + said.at(-1)!.length + 0.1;
  const throat = ctx.createOscillator(), breath = ctx.createGain(), mouth = ctx.createGain(), cut = ctx.createGain();
  throat.type = voice.human ? "sawtooth" : "square";
  const filters = STRENGTH.map((s) => {
    const f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = "bandpass";
    f.Q.value = voice.human ? 4 : 5;
    g.gain.value = s;
    throat.connect(f).connect(g).connect(mouth);
    return f;
  });
  breath.gain.value = 0;
  mouth.connect(breath);
  const thin = ctx.createBiquadFilter();
  thin.type = "highpass";
  thin.frequency.value = 330;
  breath.connect(thin).connect(cut).connect(out);
  if (voice.ring) {
    const echo = ctx.createDelay(0.05), back = ctx.createGain(), dry = ctx.createGain();
    echo.delayTime.value = voice.ring / 1000;
    back.gain.value = 0.3;
    dry.gain.value = 0.6;
    thin.connect(echo).connect(back).connect(echo);
    echo.connect(dry).connect(cut);
  }
  cut.gain.value = VOICE_LEVEL * voice.level * loudness;

  for (const s of said) {
    const t = t0 + s.at, stop = t + s.length, hz = voice.pitch * semitones(voice.human ? s.lift : Math.round(s.lift));
    MOUTHS[s.vowel].forEach((f, i) => {
      if (voice.human) filters[i].frequency.setTargetAtTime(f / voice.size, t, 0.012);
      else filters[i].frequency.setValueAtTime(f / voice.size, t);
    });
    throat.frequency.setValueAtTime(hz, t);
    if (voice.human) throat.frequency.exponentialRampToValueAtTime(hz * semitones(s.bend), stop);
    else for (let n = 1; n <= 3; n++) throat.frequency.setValueAtTime(hz * semitones(Math.round((s.bend * n) / 3)), t + (s.length * n) / 4);
    const loud = 0.55 + 0.45 * s.stress;
    breath.gain.setValueAtTime(0, t);
    breath.gain.linearRampToValueAtTime(loud, t + 0.01);
    breath.gain.setValueAtTime(loud, t + s.length * 0.55);
    breath.gain.linearRampToValueAtTime(0, stop);
  }
  throat.start(t0);
  throat.stop(end);
  throat.onended = () => cut.disconnect();
  return () => {
    const now = ctx.currentTime;
    cut.gain.setTargetAtTime(0, now, 0.012);
    if (now + 0.08 < end) throat.stop(now + 0.08);
  };
}

// The way out to the speakers. The limiter only works when several loud things land together.
export function output(ctx: Ctx): GainNode {
  const main = ctx.createGain(), limit = ctx.createDynamicsCompressor();
  main.gain.value = 1;
  limit.threshold.value = -8;
  limit.knee.value = 4;
  limit.ratio.value = 12;
  limit.attack.value = 0.002;
  limit.release.value = 0.12;
  main.connect(limit).connect(ctx.destination);
  return main;
}

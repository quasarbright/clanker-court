import type { Look, Looks } from "../game/looks";
import type { Mood } from "../game/moods";

// What everybody sounds like while their words appear: chatter with the rhythm of the sentence, not
// real speech. This file decides who sounds how and when each syllable falls. synth.ts makes the sound.
// Like a face, a voice must never hint at the truth: it depends on who's talking and the words on
// screen, and nothing here may read the story.

export interface Voice {
  pitch: number; // Hz
  size: number; // of the head: bigger makes the vowels darker
  human?: boolean; // glides between notes. A robot steps, and rings a little inside its tin head.
  ring?: number; // how long the echo inside a robot's head is, in ms
  level: number; // evens out how loud the voices are
}

export const JUDGE_VOICE: Voice = { pitch: 98, size: 1.18, ring: 5.2, level: 1.15 };
const LAWYERS = {
  prosecutor: { robot: { pitch: 164, size: 1.02, ring: 3.4, level: 1 }, human: { pitch: 208, size: 0.9, human: true, level: 1.25 } },
  defense: { robot: { pitch: 139, size: 1.08, ring: 4.4, level: 1 }, human: { pitch: 124, size: 1.06, human: true, level: 1.5 } },
} satisfies Record<string, { robot: Voice; human: Voice }>;
// The same in every case, like their looks.
export const DEFENDANT_VOICE: Voice = { pitch: 185, size: 0.94, ring: 3.8, level: 1 };
// Far enough apart to tell two witnesses from each other. Each has its place in the list, so no two match.
const WITNESS_PITCHES = [147, 220, 117, 185, 104, 131, 196, 165];

export const lawyerVoice = (side: "prosecutor" | "defense", human: boolean): Voice => LAWYERS[side][human ? "human" : "robot"];
export const FOREMAN = 5;
export const jurorVoice = (seat: number): Voice => ({ pitch: [175, 131, 208, 156, 117, 147, 233, 196][seat % 8], size: 1, ring: 3.2 + (seat % 4) * 0.5, level: 1 });

const HEAD_SIZE: Record<Look["head"], number> = { egg: 0.96, squat: 1.1, can: 1.04, bell: 1, cube: 1.06 };
export function witnessVoice(id: string | null, looks: Looks, defendantId: string): Voice {
  const i = id === null || id === defendantId ? -1 : Object.keys(looks).indexOf(id);
  if (i < 0) return DEFENDANT_VOICE;
  return { pitch: WITNESS_PITCHES[i % WITNESS_PITCHES.length], size: HEAD_SIZE[looks[id!].head], ring: 3.3 + (i % 4) * 0.6, level: 1 };
}

// ---- Syllables ----

export interface Syllable {
  at: number; // seconds from the first letter
  length: number;
  vowel: Vowel;
  lift: number; // semitones from the voice's own pitch, at the start
  bend: number; // semitones it moves by its end
  stress: number; // 0 to 1
}
export type Vowel = "a" | "e" | "i" | "o" | "u";

const GAP = 0.082; // no faster than this, or it turns into a buzz
const VOWELS: Record<string, Vowel> = { a: "a", e: "e", i: "i", o: "o", u: "u", y: "i" };

// The syllables of a piece of text, each at the moment its letters appear.
export function syllables(text: string, lettersPerSecond: number, mood: Mood = "calm"): Syllable[] {
  const out: Syllable[] = [];
  let free = 0, first = true, tune = 0;
  for (const word of text.matchAll(/[\p{L}\p{N}'’]+/gu)) {
    const after = text.slice(word.index + word[0].length).match(/^["”’)]*([.!?…]|[,;:]|\s*[—–-])?/)?.[1]?.trim();
    const ends = !!after && /[.!?…]/.test(after);
    const groups = [...word[0].matchAll(/[aeiouy]+/gi)];
    // A silent e isn't a syllable, and a number or "Mr" still gets one.
    if (groups.length > 1 && /[^aeiouy]e$/i.test(word[0])) groups.pop();
    const spots = groups.length ? groups.map((g) => ({ i: g.index, v: VOWELS[g[0][0].toLowerCase()] })) : [{ i: 0, v: "o" as Vowel }];
    spots.forEach(({ i, v }, n) => {
      // The first is on time with the word, and long words don't get to run late.
      const at = (word.index + (n ? i : 0)) / lettersPerSecond;
      if (at < free) return;
      if (first) tune = 2.5;
      // A tune that wanders down through the sentence, and is the same every time for the same words.
      const wander = ((text.charCodeAt(word.index) * 7 + word[0].length * 5 + n * 3) % 7) - 3;
      out.push({ at, length: GAP, vowel: v, lift: tune + wander * 0.7, bend: -0.3, stress: n === 0 ? (word[0].length > 3 ? 1 : 0.7) : 0.5 });
      first = false;
      tune = Math.max(-2.5, tune - 0.25);
      free = at + GAP;
    });
    const last = out.at(-1);
    if (after && last) {
      if (after === "?") Object.assign(last, { lift: 2, bend: 5, length: 0.15 });
      else if (after === "!") Object.assign(last, { lift: 4, bend: -3, length: 0.14, stress: 1 });
      else if (ends) Object.assign(last, { lift: -2.5, bend: -2.5, length: 0.14 });
      // A breath.
      free = Math.max(free, last.at + last.length + (ends ? 0.09 : 0.03));
      first = ends;
    }
  }
  // Each one fills most of the time to the next.
  out.forEach((s, i) => { s.length = Math.min(Math.max(s.length, 0.1), (out[i + 1]?.at ?? Infinity) - s.at) - 0.012; });
  const by = MOOD_LIFT[mood] ?? 0;
  return out.map((s) => ({ ...s, lift: s.lift + by }));
}

// The same feeling the face already shows, so it says nothing the player can't see.
const MOOD_LIFT: Partial<Record<Mood, number>> = { scared: 1.5, surprised: 1.5, pleased: 0.7, sad: -1.2, firm: -0.8 };

// The little noise somebody makes when they react.
export function gasp(mood: Mood): Syllable[] {
  const one = (vowel: Vowel, lift: number, bend: number, length: number, at = 0): Syllable => ({ at, length, vowel, lift, bend, stress: 0.8 });
  switch (mood) {
    case "surprised": return [one("o", 2, 6, 0.2)];
    case "confused": return [one("u", -2, 6, 0.24)];
    case "annoyed": case "firm": return [one("u", -1, -4, 0.22)];
    case "sad": return [one("a", 1, -5, 0.3)];
    case "pleased": return [one("a", 2, 1, 0.1), one("a", 4, -1, 0.12, 0.13)];
    default: return [one("u", -2, -0.5, 0.26)];
  }
}

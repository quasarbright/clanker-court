import type { CaseFile } from "./types";

// How a generated witness looks: parts from one kit, so everyone belongs to the same family.
// A look may only depend on what's in the case file (name, role). It must never hint at anything
// the player couldn't already read there.

export const WITNESS_HEADS = ["egg", "squat", "can", "bell", "cube"] as const;
export const HATS = [
  "none", "scarf", "chefHat", "headMirror", "hardHat", "policeCap", "beret", "topHat",
  "flatCap", "cowboyHat", "sunHat", "beanie", "bow", "graduationCap", "headphones",
] as const;
export const PROPS = [
  "none", "mop", "ladle", "stethoscope", "wrench", "book", "clipboard", "camera", "lanyard",
  "paintbrush", "cane", "flower", "magnifier", "newspaper", "tray", "testTube", "keys",
] as const;
export const EXTRAS = ["none", "glasses", "bowTie", "mustache", "pearls"] as const;

export type WitnessHead = (typeof WITNESS_HEADS)[number];
export type Hat = (typeof HATS)[number];
export type Prop = (typeof PROPS)[number];
export type Extra = (typeof EXTRAS)[number];

export interface Look {
  head: WitnessHead;
  color: string;
  hat: Hat;
  prop: Prop;
  extra: Extra;
}
export type Looks = Record<string, Look>; // by witness id

// Red and blue suits belong to the lawyers. Yellow, white and gray heads are the defense,
// the prosecutor and the defendant, so witnesses stay clear of those.
export const WITNESS_COLORS = [
  "#4fae9b", "#e07b4f", "#a994cf", "#7fae5a", "#4c5a6e", "#d98aa6", "#b3bd4a", "#6fb3d1",
];

// The first match wins, so the more specific jobs come first.
const BY_ROLE: [RegExp, Hat, Prop][] = [
  [/janitor|cleaner|custodian|maid|housekeep/, "scarf", "mop"],
  [/chef|cook\b|baker|caterer/, "chefHat", "ladle"],
  [/examiner|coroner|patholog|forensic|scientist|chemist|lab\b|toxicolog/, "headMirror", "testTube"],
  [/doctor|physician|nurse|surgeon|paramedic|medic\b|veterinar/, "headMirror", "stethoscope"],
  [/detective|investigator|inspector/, "flatCap", "magnifier"],
  [/police|officer|sheriff|deputy|security|guard|patrol/, "policeCap", "keys"],
  [/mechanic|engineer|plumber|electrician|technician|builder|construction|foreman|contractor/, "hardHat", "wrench"],
  [/waiter|waitress|bartender|barista|server\b|butler|steward/, "none", "tray"],
  [/artist|painter|sculptor|gallery|curator|designer/, "beret", "paintbrush"],
  [/photograph|filmmaker|videograph/, "beret", "camera"],
  [/journalist|reporter|editor|blogger/, "flatCap", "newspaper"],
  [/professor|teacher|student|scholar|librarian|historian|author|writer/, "graduationCap", "book"],
  [/priest|pastor|reverend|father [a-z]|rabbi|nun\b/, "none", "book"],
  [/farmer|rancher|gardener|florist|landscap|groundskeep/, "sunHat", "flower"],
  [/musician|violin|pianist|singer|conductor|\bdj\b|sound/, "headphones", "none"],
  [/driver|courier|delivery|taxi|chauffeur|pilot|captain/, "flatCap", "keys"],
  [/accountant|lawyer|attorney|banker|manager|secretary|assistant|clerk|receptionist|inspector|auditor/, "none", "clipboard"],
  [/owner|ceo|executive|investor|heir|mogul|baron|partner/, "topHat", "cane"],
  [/employee|colleague|coworker|staff|intern/, "none", "lanyard"],
];
// Work clothes: two people with the same job may both wear these.
const UNIFORM: Hat[] = ["scarf", "chefHat", "headMirror", "hardHat", "policeCap"];
const PLAIN_HATS: Hat[] = ["none", "bow", "beanie", "flatCap", "sunHat", "beret"];
const PLAIN_PROPS: Prop[] = ["none", "flower", "book", "newspaper", "cane"];

// Hats that wrap the head need a round one. On a square head they turn into lids.
export const HUGS: Partial<Record<Hat, readonly WitnessHead[]>> = {
  scarf: ["egg"], hardHat: ["egg", "can", "bell"], beanie: ["egg", "can", "bell"],
  policeCap: ["egg", "can", "bell"], headMirror: ["egg", "can", "bell"],
};
function headFor(hat: Hat, n: number): WitnessHead {
  const heads = HUGS[hat] ?? WITNESS_HEADS;
  return heads[n % heads.length];
}

function hash(s: string): number {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619);
  return h >>> 0;
}

function oneOf<T extends string>(list: readonly T[], v: unknown): T | null {
  return list.includes(v as T) ? (v as T) : null;
}

// Pick every witness's parts. `suggested` is whatever the model returned; anything that isn't in
// the kit is ignored. Head shape and color come from the witness's place in the list, so no two
// witnesses in a case look alike.
export function buildLooks(witnesses: CaseFile["witnesses"], suggested?: unknown): Looks {
  const all = (suggested && typeof suggested === "object" ? suggested : {}) as Record<string, unknown>;
  const start = hash(witnesses.map((w) => w.name).join("|"));
  const used = new Set<string>();
  const looks: Looks = {};
  witnesses.forEach((w, i) => {
    const h = hash(w.name + w.role);
    const raw = all[w.id];
    const s = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const job = BY_ROLE.find(([re]) => re.test(w.role.toLowerCase()));
    const fresh = <T extends string>(list: readonly T[], n: number) => {
      const left = list.filter((x) => x === "none" || !used.has(x));
      return left[n % left.length];
    };
    let hat = oneOf(HATS, s.hat) ?? job?.[1] ?? fresh(PLAIN_HATS, h);
    let prop = oneOf(PROPS, s.prop) ?? job?.[2] ?? fresh(PLAIN_PROPS, h >>> 4);
    // Two guards can both wear the cap, but then only one of them carries the keys.
    if (hat !== "none" && used.has(hat) && !(job && UNIFORM.includes(hat))) hat = fresh(PLAIN_HATS, h);
    if (prop !== "none" && used.has(prop)) prop = "none";
    used.add(hat).add(prop);
    let extra = oneOf(EXTRAS, s.extra) ?? fresh(EXTRAS, h >>> 8);
    // A low brim, glasses and raised eyebrows don't all fit on one face.
    if (extra === "glasses" && (hat === "policeCap" || hat === "headMirror")) extra = "none";
    // Someone with nothing else to tell them apart gets at least one small thing.
    if (hat === "none" && prop === "none" && extra === "none") extra = "bowTie";
    used.add(extra);
    looks[w.id] = {
      head: headFor(hat, start + i),
      color: WITNESS_COLORS[(start + i * 3) % WITNESS_COLORS.length],
      hat, prop, extra,
    };
  });
  return looks;
}

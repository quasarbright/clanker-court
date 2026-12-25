import type { Person } from "./human";
import type { Extra, Hat, Look, Prop, WitnessHead } from "../game/looks";

// Who's in the room and what they're made of. To change how a robot looks, change it here.
// The shapes themselves are in robot.ts (bodies and faces) and wear.ts (hats and props).

export type HeadShape = "wide" | "tall" | "round" | "small" | "juror" | WitnessHead;

export interface Character {
  head: HeadShape;
  color: string;
  outfit: "robe" | "suit" | "shirt" | "panel" | "plain";
  jacket?: string;
  lapel?: string;
  tie?: string;
  looseTie?: boolean;
  antenna: "none" | "short" | "straight" | "bent";
  antennaColor?: string;
  hat?: Hat;
  prop?: Prop | "gavel" | "folder";
  extra?: Extra | "goldGlasses";
  badge?: boolean;
  person?: Person; // a human instead of a robot, for a lawyer somebody is playing
}

// width, height, depth, corner radius
export const HEADS: Record<HeadShape, [number, number, number, number]> = {
  wide: [1.38, 0.92, 0.86, 0.2],
  tall: [0.84, 1.12, 0.8, 0.1],
  round: [1.06, 0.96, 0.86, 0.36],
  small: [0.9, 0.76, 0.72, 0.16],
  juror: [0.92, 0.8, 0.74, 0.2],
  egg: [1.0, 0.98, 0.86, 0.44],
  squat: [1.24, 0.74, 0.82, 0.2],
  can: [0.94, 1.0, 0.86, 0.12],
  bell: [1.04, 0.98, 0.84, 0.24],
  cube: [1.02, 0.9, 0.86, 0.1],
};

export const JUDGE: Character = {
  head: "wide", color: "#9fb0b3", outfit: "robe", antenna: "short", antennaColor: "gold", prop: "gavel", extra: "goldGlasses",
};
export const PROSECUTOR: Character = {
  head: "tall", color: "#d8d4c8", outfit: "suit", jacket: "#a5323a", lapel: "#7f2129", tie: "#2b2b33",
  antenna: "straight", antennaColor: "#a5323a", prop: "folder",
};
export const DEFENSE: Character = {
  head: "round", color: "#e3b34c", outfit: "suit", jacket: "#2c62b0", lapel: "#1f4886", tie: "#d9793a", looseTie: true,
  antenna: "bent", antennaColor: "#d9793a",
};
// The same two jobs when somebody is playing them. Two players are always these two, so they
// never look alike.
const human = (suit: Character, person: Person): Character => ({ ...suit, color: person.skin, antenna: "none", person });
const PROSECUTOR_PERSON = human(PROSECUTOR, {
  skin: "#e8b48e", hair: "#33211c", style: "bun", lashes: true, lips: "#b5574f",
  face: 0.93, jaw: 0.9, shoulders: 0.96, waist: 0.88,
});
const DEFENSE_PERSON = human(DEFENSE, {
  skin: "#efbc98", hair: "#6b3f24", style: "short", rolledSleeves: true, lips: "#b8685a",
  face: 1.04, jaw: 1.1, shoulders: 1.08, waist: 1.05,
});
// A lawyer somebody is playing is a person, and one played by the AI is a robot.
export function lawyerCharacter(side: "prosecutor" | "defense", human: boolean): Character {
  if (side === "prosecutor") return human ? PROSECUTOR_PERSON : PROSECUTOR;
  return human ? DEFENSE_PERSON : DEFENSE;
}

// Always the same plain robot, in every case: the defendant's look says nothing about them.
export const DEFENDANT: Character = {
  head: "small", color: "#b7b9ad", outfit: "shirt", jacket: "#8b8f94", antenna: "short",
};
export const JURORS: Character[] = [
  "#d98f4e", "#5a6470", "#7fae6a", "#cdbf9a", "#3f4a57", "#c46a6a", "#7aa7c4", "#8d6fa3",
].map((color) => ({ head: "juror", color, outfit: "plain", badge: true, antenna: "short" }));

export function witnessCharacter(l: Look): Character {
  return {
    head: l.head, color: l.color, outfit: "panel", antenna: l.hat === "none" ? "short" : "none",
    hat: l.hat, prop: l.prop, extra: l.extra,
  };
}

// ---- Faces ----

export type Mouth = "flat" | "open" | "wobble" | "smile" | "o" | "shout" | "small";
export interface Face {
  brow: [angle: number, lift: number] | null;
  eye: number; // size
  mouth: Mouth;
  look?: [number, number]; // where the eyes point
}
export const FACES = {
  neutral: { brow: null, eye: 1, mouth: "flat" },
  talk: { brow: [0, 0.02], eye: 1, mouth: "open" },
  stern: { brow: [0.28, -0.02], eye: 0.95, mouth: "flat" },
  sternTalk: { brow: [0.28, -0.02], eye: 1, mouth: "open" },
  worried: { brow: [-0.38, 0.04], eye: 1.08, mouth: "wobble" },
  worriedTalk: { brow: [-0.38, 0.05], eye: 1.12, mouth: "open" },
  shout: { brow: [0.42, -0.01], eye: 1.12, mouth: "shout" },
  shock: { brow: [-0.2, 0.09], eye: 1.3, mouth: "o" },
  pleased: { brow: [0, 0.03], eye: 1.05, mouth: "smile" },
  think: { brow: [-0.12, 0.05], eye: 1, mouth: "small", look: [0.045, 0.05] },
} satisfies Record<string, Face>;
export type FaceName = keyof typeof FACES;

export type Pose = "rest" | "hang" | "desk" | "stand" | "point" | "rail" | "hold" | "gavel";

// What a lawyer standing up has in the hand on side `s`. The folder goes to the witness stand too.
export function carriedIn(c: Character, pose: Pose, s: -1 | 1): "briefcase" | "folder" | null {
  if (c.outfit !== "suit") return null;
  if (c.prop === "folder") return s < 0 && (pose === "stand" || pose === "hang") ? "folder" : null;
  return s > 0 && pose === "hang" ? "briefcase" : null;
}

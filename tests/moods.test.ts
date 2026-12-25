import { expect, test } from "vitest";
import { castFor, readFaces, REST } from "../src/game/moods";
import type { Faces } from "../src/game/moods";
import { FACES, listeningFace, randomTweak, talkingFace } from "../src/courtroom/characters";
import type { FaceName } from "../src/courtroom/characters";
import type { TranscriptEntry, TrialState } from "../src/game/types";

let n = 0;
const line = (kind: string, speaker: string, witnessId = "w", faces?: Faces) =>
  ({ id: `e${n++}`, kind, speaker, text: "Hello.", at: { witnessId }, faces }) as unknown as TranscriptEntry;
const room = (transcript: TranscriptEntry[] = [], extra = {}) =>
  ({ playerRole: "defense", multiplayerRole: null, caseFile: { defendant: { id: "d" } }, transcript, ...extra }) as unknown as TrialState;
const wild = { outrageous: true, judge: "surprised", lawyer: "confused", jury: "surprised" };

test("nobody on the stand can look guilty, and the defendant has fewer faces still", () => {
  const witness = castFor(line("answer", "W"), room())!.speaker!, defendant = castFor(line("answer", "John", "d"), room())!.speaker!;
  expect(defendant).toEqual(["calm", "firm", "sad", "surprised", "confused"]);
  expect(witness).toEqual(expect.arrayContaining(defendant));
  const cast = castFor(line("answer", "John", "d"), room())!;
  for (const m of ["scared", "nervous", "guilty", "pleased", "annoyed", 3, null]) expect(readFaces({ speaker: m }, cast, room())).toEqual({});
});

test("the judge and the AI's lawyer only react to something outrageous", () => {
  const e = line("answer", "W"), cast = castFor(e, room())!;
  expect(readFaces({ ...wild, outrageous: false, jury: "none" }, cast, room())).toEqual({});
  expect(readFaces(wild, cast, room())).toEqual({ judge: "surprised" });
  expect(readFaces({ ...wild, judge: "none" }, cast, room())).toEqual({ lawyer: { side: "prosecution", mood: "confused" } });
});

test("a seat that just reacted rests before it reacts again", () => {
  for (const [seat, faces] of [["judge", { judge: "surprised" }], ["lawyer", { lawyer: { side: "prosecution", mood: "annoyed" } }], ["jury", { jury: "sad" }]] as const) {
    const first = line("answer", "W", "w", faces as Faces), filler = Array.from({ length: REST[seat] }, () => line("answer", "W")), e = line("answer", "W");
    expect(castFor(e, room([first, ...filler.slice(1), e]))![seat]).toBeUndefined();
    expect(castFor(e, room([first, ...filler, e]))![seat]).toBeDefined();
  }
});

test("a person's face is never picked for them, and court business gets no reactions", () => {
  const two = room([], { multiplayerRole: "host" });
  expect(castFor(line("question", "Prosecutor"), two)!.lawyer).toBeUndefined();
  expect(castFor(line("question", "Prosecutor"), two)!.judge).toBeDefined();
  for (const kind of ["system", "objection", "ruling", "verdict"]) expect(castFor(line(kind, "Judge"), room())).toBeNull();
  // The AI's own lawyer asks sensible questions, so only the witness listens to them.
  expect(Object.keys(castFor(line("question", "Prosecutor"), room())!)).toEqual(["witness"]);
});

test("every mood has a face, and the small differences never reach the everyday ones", () => {
  for (const m of ["calm", "firm", "annoyed", "sad", "scared", "surprised", "pleased", "confused", "thinking"] as const) {
    expect(FACES[listeningFace(m)]).toBeDefined();
    expect(FACES[talkingFace(m)]).toHaveProperty("closed");
  }
  for (const name of Object.keys(FACES) as FaceName[]) {
    const t = randomTweak(name, () => 1);
    expect(Math.abs(t.mouth.tilt)).toBeLessThanOrEqual(name === "neutral" || name === "talk" ? 0 : 0.05);
  }
});


import { expect, test } from "vitest";
import { moodOf, shotForEntry, shotForPrompt, shotForWaiting } from "../src/courtroom/direct";
import type { TranscriptEntry, TrialState } from "../src/game/types";

const at = (witnessId: string) => ({ witnessId, witnessName: "W", stage: "direct" as const, question: 1 });
const line = (kind: string, speaker: string, text = "Hello.", witnessId = "w") =>
  ({ id: "1", kind, speaker, text, at: at(witnessId) }) as unknown as TranscriptEntry;

test("the defendant's face never changes with what they say", () => {
  const says = ["I didn't do it!", "I'm so sorry, I was scared.", "Yes.", "That's a lie, how dare you!"];
  const faces = says.map((t) => shotForEntry(line("answer", "John Doe", t, "d"), 0, "d").faces.witness);
  expect(new Set(faces)).toEqual(new Set(["talk"]));
  // The same words do change another witness's face.
  expect(new Set(says.map((t) => shotForEntry(line("answer", "W", t), 0, "d").faces.witness)).size).toBe(3);
});

test("the camera and faces never depend on the hidden truth", () => {
  const state = (guilty: boolean) => ({
    phase: "prosecutionWitnesses", playerRole: "defense", transcript: [], trueStory: { groundTruthGuilty: guilty },
    exam: { witnessId: "d", witnessName: "John", examiner: "prosecution", stage: "direct", questionCount: 0, pendingQuestion: null, decision: null },
  }) as unknown as TrialState;
  expect(shotForWaiting(state(true), false)).toEqual(shotForWaiting(state(false), false));
  expect(shotForPrompt(state(true))).toEqual(shotForPrompt(state(false)));
});

test("every kind of line has a shot, and the person speaking is in it", () => {
  expect(shotForEntry(line("question", "Prosecutor"), 0, "d")).toMatchObject({ view: "wide", narrowView: "prosecutor", talking: "prosecutor" });
  expect(shotForEntry(line("objection", "Defense"), 0, "d")).toMatchObject({ view: "defense", faces: { defense: "shout" } });
  expect(shotForEntry(line("ruling", "Judge"), 0, "d")).toMatchObject({ view: "judge", gavel: true });
  expect(shotForEntry(line("answer", "W"), 0, "d")).toMatchObject({ view: "witness", talking: "witness" });
  expect(shotForEntry(line("opening", "Defense"), 0, "d")).toMatchObject({ addressing: "defense", witnessId: null });
  expect(shotForEntry(line("verdict", "Jury"), 0, "d")).toMatchObject({ view: "jury", talking: "jury" });
  expect(shotForEntry(line("system", "Court"), 0, "d").view).toBe("witness");
});

test("mood comes from the words", () => {
  expect(moodOf("I was at the bar.")).toBe("talk");
  expect(moodOf("I was terrified.")).toBe("worriedTalk");
  expect(moodOf("That's a lie.")).toBe("sternTalk");
  // Words that only sound like a feeling would read as a clue.
  for (const plain of ["She didn't seem nervous at all.", "No, I wasn't scared.", "I was not afraid of him.", "He was terribly polite.", "Good morning!"]) {
    expect(moodOf(plain)).toBe("talk");
  }
});

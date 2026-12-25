import { expect, test } from "vitest";
import { humanLawyers, moodOf, shotForEntry, shotForPrompt, shotForWaiting } from "../src/courtroom/direct";
import type { Side, TranscriptEntry, TrialState } from "../src/game/types";

const at = (witnessId: string, examiner: Side = "prosecution") => ({ witnessId, witnessName: "W", stage: "direct" as const, examiner, question: 1 });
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
  expect(shotForEntry(line("question", "Prosecutor"), 0, "d")).toMatchObject({ view: "exam", talking: "prosecutor" });
  expect(shotForEntry(line("objection", "Defense"), 0, "d")).toMatchObject({ view: "defense", faces: { defense: "shout" } });
  expect(shotForEntry(line("ruling", "Judge"), 0, "d")).toMatchObject({ view: "judge", gavel: true });
  expect(shotForEntry(line("answer", "W"), 0, "d")).toMatchObject({ view: "witness", talking: "witness" });
  expect(shotForEntry(line("opening", "Defense"), 0, "d")).toMatchObject({ addressing: "defense", witnessId: null });
  expect(shotForEntry(line("verdict", "Jury"), 0, "d")).toMatchObject({ view: "jury", talking: "jury" });
  expect(shotForEntry(line("system", "Court"), 0, "d").view).toBe("witness");
});

test("the player's lawyer comes into view when it's their turn to ask", () => {
  const answer = line("answer", "W", "I was terrified.");
  expect(shotForEntry(answer, 0, "d").view).toBe("witness");
  expect(shotForEntry(answer, 0, "d", true)).toEqual({ ...shotForEntry(answer, 0, "d"), view: "exam" });
  expect(shotForEntry(line("ruling", "Judge"), 0, "d", true).view).toBe("judge");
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

test("the lawyer asking is up at the stand for every line of the examination, on both sides", () => {
  for (const [side, asks, objects] of [["prosecution", "Prosecutor", "Defense"], ["defense", "Defense", "Prosecutor"]] as const) {
    const seat = asks === "Prosecutor" ? "prosecutor" : "defense";
    for (const id of ["w", "d"]) for (const stage of ["direct", "cross"] as const) {
      const said = (kind: string, speaker: string, moment?: string) =>
        shotForEntry({ ...line(kind, speaker), at: { ...at(id, side), stage, moment } } as TranscriptEntry, 0, "d");
      for (const s of [said("question", asks), said("objection", objects), said("ruling", "Judge"), said("answer", "W"), said("system", "Court", "called"), said("system", "Court", "cross")]) {
        expect(s.examiner).toBe(seat);
      }
      expect(said("system", "Court", "excused").examiner).toBeNull();
      const state = (pendingQuestion: string | null, playerRole: string, decision: object | null = null) => ({
        phase: side === "prosecution" ? "prosecutionWitnesses" : "defenseWitnesses", playerRole, transcript: [],
        exam: { witnessId: id, witnessName: "W", examiner: side, stage, questionCount: 0, pendingQuestion, decision },
      }) as unknown as TrialState;
      // Thinking of a question, writing one, and waiting for the answer.
      expect(shotForWaiting(state(null, "prosecutor"), false)).toMatchObject({ view: "exam", examiner: seat });
      expect(shotForPrompt(state(null, seat))).toMatchObject({ view: "exam", examiner: seat });
      expect(shotForWaiting(state("Q?", seat, { reason: null }), false)).toMatchObject({ view: "witness", examiner: seat });
    }
  }
});

test("the lawyers played by people are humans, and the AI's lawyer is a robot", () => {
  expect(humanLawyers({ playerRole: "defense", multiplayerRole: null })).toEqual({ prosecutor: false, defense: true });
  expect(humanLawyers({ playerRole: "prosecutor", multiplayerRole: null })).toEqual({ prosecutor: true, defense: false });
  for (const multiplayerRole of ["host", "guest"] as const) {
    expect(humanLawyers({ playerRole: "defense", multiplayerRole })).toEqual({ prosecutor: true, defense: true });
  }
});

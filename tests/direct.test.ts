import { expect, test } from "vitest";
import { humanLawyers, shotForEntry, shotForPrompt, shotForReaction, shotForWaiting } from "../src/courtroom/direct";
import type { Side, TranscriptEntry, TrialState } from "../src/game/types";

const at = (witnessId: string, examiner: Side = "prosecution") => ({ witnessId, witnessName: "W", stage: "direct" as const, examiner, question: 1 });
const line = (kind: string, speaker: string, text = "Hello.", witnessId = "w") =>
  ({ id: "1", kind, speaker, text, at: at(witnessId) }) as unknown as TranscriptEntry;

test("the camera and faces never depend on the hidden truth", () => {
  const state = (guilty: boolean) => ({
    phase: "prosecutionWitnesses", playerRole: "defense", transcript: [], trueStory: { groundTruthGuilty: guilty },
    exam: { witnessId: "d", witnessName: "John", examiner: "prosecution", stage: "direct", questionCount: 0, pendingQuestion: null, decision: null },
  }) as unknown as TrialState;
  expect(shotForWaiting(state(true), false)).toEqual(shotForWaiting(state(false), false));
  expect(shotForPrompt(state(true))).toEqual(shotForPrompt(state(false)));
});

test("every kind of line has a shot, and the person speaking is in it", () => {
  expect(shotForEntry(line("question", "Prosecutor"), 0)).toMatchObject({ view: "exam", talking: "prosecutor" });
  expect(shotForEntry(line("objection", "Defense"), 0)).toMatchObject({ view: "defense", faces: { defense: "shout" } });
  expect(shotForEntry(line("ruling", "Judge"), 0)).toMatchObject({ view: "judge", gavel: true });
  expect(shotForEntry(line("answer", "W"), 0)).toMatchObject({ view: "witness", talking: "witness" });
  expect(shotForEntry(line("opening", "Defense"), 0)).toMatchObject({ addressing: "defense", witnessId: null });
  expect(shotForEntry(line("verdict", "Jury"), 0)).toMatchObject({ view: "jury", talking: "jury" });
  expect(shotForEntry(line("system", "Court"), 0).view).toBe("witness");
});

test("the player's lawyer comes into view when it's their turn to ask", () => {
  const answer = line("answer", "W", "I was terrified.");
  expect(shotForEntry(answer, 0).view).toBe("witness");
  expect(shotForEntry(answer, 0, { playerAsksNext: true })).toEqual({ ...shotForEntry(answer, 0), view: "exam" });
  expect(shotForEntry(line("ruling", "Judge"), 0, { playerAsksNext: true }).view).toBe("judge");
});

test("a face only shows what was picked for the line, and only once the line has been read", () => {
  const answer = { ...line("answer", "W"), faces: { speaker: "sad" as const } };
  expect(shotForEntry(answer, 0).faces.witness).toBe("sadTalk");
  expect(shotForEntry(line("answer", "W"), 0).faces.witness).toBe("talk");
  const question = { ...line("question", "Defense"), faces: { witness: "confused" as const } };
  expect(shotForEntry(question, 0).faces.witness).toBeUndefined();
  expect(shotForEntry(question, 0, { heard: true }).faces.witness).toBe("confused");
});

test("reactions cut to whoever is reacting, and nobody else changes", () => {
  expect(shotForReaction(line("answer", "W"))).toBeNull();
  expect(shotForReaction({ ...line("answer", "W"), faces: { speaker: "sad" } })).toBeNull();
  expect(shotForReaction({ ...line("answer", "W"), faces: { judge: "surprised" } })).toMatchObject({ view: "judge", faces: { judge: "surprised" } });
  for (const id of ["a", "b", "c-1", "9f"]) {
    const s = shotForReaction({ ...line("answer", "W"), id, faces: { jury: "confused" } })!;
    expect(s.view).toBe("jury");
    expect(Object.values(s.jurorFaces!)).toEqual(["confused", "confused"]);
  }
  // The lawyer who's asking stands by the witness, and the other one is at their table.
  const lawyer = { side: "prosecution" as const, mood: "annoyed" as const };
  expect(shotForReaction({ ...line("answer", "W"), faces: { lawyer } })!.view).toBe("exam");
  expect(shotForReaction({ ...line("answer", "W"), at: at("w", "defense"), faces: { lawyer } })!.view).toBe("prosecutor");
});

test("the judge and the lawyers keep a straight face while they think", () => {
  const exam = { witnessId: "w", witnessName: "W", examiner: "defense", stage: "direct", questionCount: 0, pendingQuestion: "Q?", decision: null };
  const state = (decision: unknown) => ({ phase: "defenseWitnesses", playerRole: "defense", transcript: [], exam: { ...exam, decision } }) as unknown as TrialState;
  expect(shotForWaiting(state(null), false)).toMatchObject({ view: "prosecutor", faces: {} });
  expect(shotForWaiting(state({ reason: "leading", sustained: null }), false)).toMatchObject({ view: "judge", faces: {} });
  expect(shotForWaiting(state({ reason: null, sustained: null }), false).faces).toEqual({ witness: "think" });
});

test("the lawyer asking is up at the stand for every line of the examination, on both sides", () => {
  for (const [side, asks, objects] of [["prosecution", "Prosecutor", "Defense"], ["defense", "Defense", "Prosecutor"]] as const) {
    const seat = asks === "Prosecutor" ? "prosecutor" : "defense";
    for (const id of ["w", "d"]) for (const stage of ["direct", "cross"] as const) {
      const said = (kind: string, speaker: string, moment?: string) =>
        shotForEntry({ ...line(kind, speaker), at: { ...at(id, side), stage, moment } } as TranscriptEntry, 0);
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

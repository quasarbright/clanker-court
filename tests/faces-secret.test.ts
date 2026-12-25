import { afterAll, expect, test, vi } from "vitest";
import type { TrialState } from "../src/game/types";

vi.stubGlobal("localStorage", { getItem: () => "key", setItem: () => {}, removeItem: () => {} });
vi.stubGlobal("location", { origin: "" });
afterAll(() => vi.unstubAllGlobals());

// Plays one question to the defendant through the real store, with a stand-in for the AI.
async function ask(faceReply: () => Promise<string>) {
  const { useGame } = await import("../src/store/gameStore");
  const sent: string[] = [];
  vi.stubGlobal("fetch", async (_: string, init: { body: string }) => {
    sent.push(init.body);
    const content = init.body.includes("facial expressions") ? await faceReply()
      : init.body.includes("witness stand") ? "I went home." : '{"object": false, "reason": ""}';
    return { ok: true, json: async () => ({ choices: [{ message: { content } }] }) };
  });
  useGame.getState().reset();
  useGame.setState({
    phase: "defenseWitnesses", playerRole: "defense",
    trueStory: { crime: "SECRET", groundTruthGuilty: true }, briefs: [{ poiId: "d", name: "John", isDefendant: true, brief: "SECRET: I did it." }],
    personas: { judge: "", jury: "", opposingCounsel: "" },
    caseFile: { witnesses: [], defendant: { id: "d", name: "John" } },
    exam: { witnessId: "d", witnessName: "John", stage: "direct", examiner: "defense", questionCount: 0, directSummary: [], pendingQuestion: null, decision: null },
  } as unknown as TrialState);
  await useGame.getState().askQuestion("Where did you go?");
  await new Promise((r) => setTimeout(r, 0));
  return { sent, state: useGame.getState() };
}

test("the AI picking faces only ever gets the words said aloud", async () => {
  const { sent, state } = await ask(async () => '{"speaker": "sad", "witness": "confused"}');
  const faces = sent.filter((b) => b.includes("facial expressions"));
  expect(faces).toHaveLength(2); // the question and the answer
  for (const b of faces) expect(b).not.toContain("SECRET");
  expect(sent.some((b) => b.includes("SECRET"))).toBe(true); // the witness's own call does get it
  expect(state.transcript.map((e) => e.faces)).toEqual([{ witness: "confused" }, { speaker: "sad" }]);
});

test("the trial goes on without faces when that call fails", async () => {
  const { state } = await ask(async () => { throw new Error("no"); });
  expect(state.error).toBeNull();
  expect(state.transcript.map((e) => [e.kind, e.faces])).toEqual([["question", undefined], ["answer", undefined]]);
});

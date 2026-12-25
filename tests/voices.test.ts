import { expect, test } from "vitest";
import { buildLooks } from "../src/game/looks";
import { gasp, syllables, witnessVoice } from "../src/sound/voices";

const lines = [
  "I saw him take two glasses, yes. But I couldn't tell you where he went with them!",
  "Did you see it?", "12:43. Mr. Grant... no.", "Objection! Leading.", "Hmm", "一二三", "strengths rhythm queue", "",
];

test("syllables never overlap, run backwards or outlast the words by more than a moment", () => {
  for (const line of lines) {
    const s = syllables(line, 70);
    if (/\p{L}/u.test(line)) expect(s.length).toBeGreaterThan(0);
    s.forEach((x, i) => {
      expect(x.length).toBeGreaterThan(0.03);
      if (i) expect(x.at).toBeGreaterThanOrEqual(s[i - 1].at + s[i - 1].length);
    });
    if (s.length) expect(s.at(-1)!.at + s.at(-1)!.length).toBeLessThan(line.length / 70 + 0.2);
  }
});

test("a question ends going up, and a statement going down", () => {
  expect(syllables("Did you see it?", 70).at(-1)!.bend).toBeGreaterThan(0);
  expect(syllables("I did not see it.", 70).at(-1)!.bend).toBeLessThan(0);
});

test("no two witnesses in a case sound alike, and the defendant sounds the same in every case", () => {
  const people = Array.from({ length: 8 }, (_, i) => ({ id: `w${i}`, name: `N${i}`, role: "guest" }));
  const looks = buildLooks(people);
  expect(new Set(people.map((p) => witnessVoice(p.id, looks, "d").pitch)).size).toBe(8);
  expect(witnessVoice("d", looks, "d")).toEqual(witnessVoice("d", buildLooks(people.slice(0, 3)), "d"));
});

test("every reaction makes a sound", () => {
  for (const m of ["calm", "firm", "annoyed", "sad", "scared", "surprised", "pleased", "confused", "thinking"] as const) expect(gasp(m).length).toBeGreaterThan(0);
});

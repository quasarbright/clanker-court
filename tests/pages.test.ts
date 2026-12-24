import { expect, test } from "vitest";
import { pageStarts, pageText } from "../src/game/pages";
import { next } from "../src/components/usePlayback";

const pages = (t: string, n: number) => {
  const s = pageStarts(t, n);
  return s.map((_, i) => pageText(t, s, i));
};

test("short lines stay on one page", () => {
  expect(pages("No. I never saw him.", 100)).toEqual(["No. I never saw him."]);
  expect(pages("", 100)).toEqual([""]);
});

test("long lines break between sentences, never after a title", () => {
  const t = "The guard saw two people that night, and neither was Mr. Grant. The other one was Dr. Okafor, who left early.";
  expect(pages(t, 70)).toEqual([
    "The guard saw two people that night, and neither was Mr. Grant.",
    "The other one was Dr. Okafor, who left early.",
  ]);
  for (let n = 45; n < 110; n++) for (const p of pages(t, n)) expect(p).not.toMatch(/\b(Mr|Dr)\.$/);
});

test("no words are lost and every page fits, whatever the text", () => {
  const words = "We all heard it. Did you? J. Doe left at 11:43; nobody (not one) spoke!\n\nThen: silence".split(" ");
  for (let len = 1; len < 200; len += 7) {
    const t = Array.from({ length: len }, (_, i) => words[(i * 5) % words.length]).join(" ");
    const got = pages(t, 120);
    expect(got.join(" ").replace(/\s+/g, " ")).toBe(t.replace(/\s+/g, " ").trim());
    for (const p of got) expect(p.length).toBeLessThanOrEqual(120);
  }
  expect(pages("x".repeat(500), 120).join("")).toBe("x".repeat(500));
});

test("playback goes page by page, then line by line, and stops at the end", () => {
  expect(next({ line: 0, offset: 0 }, [0, 50], 2)).toEqual({ line: 0, offset: 50 });
  expect(next({ line: 0, offset: 50 }, [0, 50], 2)).toEqual({ line: 1, offset: 0 });
  expect(next({ line: 2, offset: 0 }, [0], 2)).toEqual({ line: 2, offset: 0 });
});

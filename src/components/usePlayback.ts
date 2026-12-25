import { useCallback, useEffect, useMemo, useReducer, useState } from "react";
import type { TranscriptEntry } from "../game/types";
import { pageStarts, pageText } from "../game/pages";
import { shotForReaction } from "../courtroom/direct";
import { REACTION_MS } from "./useReaction";

// The trial can run ahead of the player: while they read an answer, the AI is already working on
// the next line. Playback walks through the transcript at the player's own pace.
//
// `line` is the transcript entry on screen. One past the end means the player has read
// everything, so they're either waiting for the court or being asked for something.

export interface Position { line: number; offset: number } // offset: where the shown page starts

export function next(p: Position, starts: number[], lines: number): Position {
  const after = starts.find((s) => s > p.offset);
  if (after !== undefined) return { ...p, offset: after };
  return { line: Math.min(p.line + 1, lines), offset: 0 };
}

const LETTERS_PER_SECOND = 70;
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// The words wait for the moment in the room: the gavel comes down, the foreman gets up.
const holdMs = (e: TranscriptEntry | null) => (reducedMotion() ? 0 : e?.kind === "ruling" ? 550 : e?.kind === "verdict" ? 900 : 0);

// How long a line stays up before moving on by itself. Null means it waits for the player.
function autoAdvanceMs(e: TranscriptEntry, mySpeaker: string): number | null {
  if (e.kind === "objection") return 1500; // a held breath before the ruling
  if (e.kind === "system") return 1200 + Math.max(0, e.text.length - 40) * 20; // the clerk's notices
  // The player wrote it, so it only stays longer to show somebody's reaction.
  if (e.speaker === mySpeaker) return shotForReaction(e) ? REACTION_MS : 1300;
  return null;
}

export function usePlayback(transcript: TranscriptEntry[], capacity: number, mySpeaker: string, holdsForInput: boolean) {
  const [pos, setPos] = useReducer((_: Position, p: Position) => p, { line: 0, offset: 0 });
  const entry = pos.line < transcript.length ? transcript[pos.line] : null;
  // In a two-player game every update replaces the entries with fresh copies, so the hooks below
  // depend on the words and not on the entry itself.
  const full = entry?.text ?? "";
  const mine = entry?.speaker === mySpeaker;
  const starts = useMemo(() => pageStarts(full, capacity), [full, capacity]);
  const page = Math.max(0, starts.findLastIndex((s) => s <= pos.offset));
  const text = pageText(full, starts, page);
  const lastPage = page === starts.length - 1;
  const lastLine = pos.line >= transcript.length - 1;

  // Letters appear quickly, and a press shows the rest at once.
  const key = `${entry?.id}/${page}`;
  const hold = page === 0 ? holdMs(entry) : 0;
  const [typed, setTyped] = useState({ key: "", count: 0 });
  const count = typed.key === key ? typed.count : 0;
  const done = count >= text.length;
  useEffect(() => {
    if (!text) return;
    const start = performance.now() + hold;
    const timer = setInterval(() => {
      const n = reducedMotion() ? text.length : Math.max(0, Math.ceil(((performance.now() - start) / 1000) * LETTERS_PER_SECOND));
      setTyped((t) => (t.key === key && t.count >= n ? t : { key, count: Math.min(n, text.length) }));
      if (n >= text.length) clearInterval(timer);
    }, 40);
    return () => clearInterval(timer);
  }, [key, text, hold]);

  const holds = lastLine && lastPage && holdsForInput;
  const reading = !!entry;
  const advance = useCallback(() => {
    if (!reading) return;
    if (!done) setTyped({ key, count: text.length });
    else if (!holds) setPos(next({ ...pos, offset: starts[page] }, starts, transcript.length));
  }, [reading, done, holds, key, text, pos, starts, page, transcript.length]);

  // The player has answered what this line asked of them, so leave it.
  const leave = useCallback(() => setPos({ line: pos.line + 1, offset: 0 }), [pos.line]);

  // Some lines move on by themselves once they've been read out.
  const wait = entry && autoAdvanceMs(entry, mySpeaker);
  useEffect(() => {
    if (!wait || !done || holds) return;
    // The player's own long statement doesn't need reading back page by page.
    const timer = setTimeout(
      () => setPos(mine ? { line: pos.line + 1, offset: 0 } : next({ ...pos, offset: starts[page] }, starts, transcript.length)),
      wait,
    );
    return () => clearTimeout(timer);
  }, [wait, done, holds, mine, pos, starts, page, transcript.length]);

  return {
    entry, page, text, count, done,
    heard: !!entry && done && lastPage, // all of this line has been on screen
    caughtUp: !entry || (lastLine && lastPage), // nothing left to read after this
    waiting: !entry,
    lines: pos.line, // how many lines have been read, for the transcript
    advance, leave,
  };
}

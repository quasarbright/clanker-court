import { useEffect, useRef } from "react";
import type { Looks } from "../game/looks";
import { LETTERS_PER_SECOND } from "../game/pages";
import type { TranscriptEntry } from "../game/types";
import { lawyerNamed } from "../courtroom/direct";
import type { Lawyer, Shot } from "../courtroom/direct";
import { play, say, useSound } from "./player";
import { FOREMAN, JUDGE_VOICE, gasp, jurorVoice, lawyerVoice, syllables, witnessVoice } from "./voices";
import type { Voice } from "./voices";

// Without the motion the letters don't appear one by one, so there's only a word or two to hear.
const SHORT = 0.9;
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

interface Trial {
  entry: TranscriptEntry | null; // the line on screen
  text: string; // of the page on screen
  page: number;
  count: number; // letters shown
  done: boolean;
  covered: boolean; // something is open on top
  reactingTo: TranscriptEntry | null; // the camera is on somebody reacting to this line
  shot: Shot;
  humans: Record<Lawyer, boolean>;
  looks: Looks;
  defendantId: string;
  iWon: (guilty: boolean) => boolean;
}

// The clerk's notices are read, not spoken.
function voiceOf(e: TranscriptEntry, t: Pick<Trial, "humans" | "looks" | "defendantId">): Voice | null {
  const lawyer = lawyerNamed(e.speaker);
  if (lawyer) return lawyerVoice(lawyer, t.humans[lawyer]);
  if (e.kind === "ruling") return JUDGE_VOICE;
  if (e.kind === "verdict") return jurorVoice(FOREMAN);
  if (e.kind === "answer") return witnessVoice(e.at?.witnessId ?? null, t.looks, t.defendantId);
  return null;
}

const MUTTER = ["I don't know about that one.", "Did you hear what they said?", "Well, he was there all evening.", "And the glass?", "Hmm, maybe so.", "No, no, before that."];

export function useTrialSound(t: Trial) {
  const { entry, page, text, count, done, covered, reactingTo, shot } = t;
  const on = useSound((s) => s.on);
  const now = useRef(t);
  useEffect(() => { now.current = t; });

  // Whoever's talking chatters while their letters appear. It picks up from the letters already on
  // screen, after the sound is turned on or a popup is closed.
  const line = entry?.id, talking = !!entry && count > 0 && (!done || reducedMotion()) && !covered && on;
  useEffect(() => {
    const { entry: e, count: shown } = now.current;
    const voice = e && talking && voiceOf(e, now.current);
    if (!voice) return;
    const short = reducedMotion(), from = short ? 0 : shown / LETTERS_PER_SECOND;
    const said = syllables(text, LETTERS_PER_SECOND, e.kind === "answer" ? e.faces?.speaker : undefined)
      .filter((s) => s.at >= from - 0.06 && !(short && s.at > SHORT)).map((s) => ({ ...s, at: Math.max(0, s.at - from) }));
    return say(said, voice, { loudness: e.kind === "objection" ? 1.5 : 1 });
  }, [line, page, text, talking]);

  // Each line's own sound, once. The gavel is played by the stage when it lands.
  const heard = useRef("");
  useEffect(() => {
    const e = now.current.entry;
    if (!e || heard.current === e.id) return;
    heard.current = e.id;
    if (e.kind === "objection") play("slam");
    if (e.kind === "verdict") play(now.current.iWon(e.outcome === "guilty") ? "won" : "lost", 0.75); // with the big word
  }, [line]);

  // Whoever the camera cuts to makes a small noise.
  const reaction = reactingTo?.id;
  useEffect(() => {
    const e = now.current.reactingTo;
    if (!e || now.current.covered) return;
    const { judge, lawyer, jury } = e.faces ?? {};
    const quiet = (delay = 0) => ({ delay, loudness: 0.6 });
    if (judge) say(gasp(judge), JUDGE_VOICE, quiet(0.15));
    else if (lawyer) {
      const who: Lawyer = lawyer.side === "prosecution" ? "prosecutor" : "defense";
      say(gasp(lawyer.mood), lawyerVoice(who, now.current.humans[who]), quiet(0.15));
    } else if (jury) {
      Object.keys(now.current.shot.jurorFaces ?? {}).forEach((seat, i) => say(gasp(jury), jurorVoice(+seat), quiet(0.15 + i * 0.17)));
    }
  }, [reaction]);

  // The jurors mutter to each other while they decide.
  const muttering = !!shot.juryTalks && !covered && on;
  useEffect(() => {
    if (!muttering) return;
    let n = 0;
    const stops: (() => void)[] = [];
    const next = () => {
      stops.splice(0, Math.max(0, stops.length - 3));
      stops.push(say(syllables(MUTTER[n % MUTTER.length], 45), jurorVoice((n * 3 + 1) % 8), { loudness: 0.35 }));
      n++;
    };
    next();
    const timer = setInterval(next, 520);
    return () => { clearInterval(timer); stops.forEach((stop) => stop()); };
  }, [muttering]);
}

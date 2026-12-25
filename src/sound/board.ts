// The sound board, at /clanker-court/sounds.html: every sound in the game, played by the game's own code.
// Nothing in the game links here.
import "@fontsource/zilla-slab/latin-500.css";
import "@fontsource/zilla-slab/latin-600.css";
import "@fontsource/zilla-slab/latin-700.css";
import "../index.css";
import { buildLooks } from "../game/looks";
import { LETTERS_PER_SECOND } from "../game/pages";
import type { Mood } from "../game/moods";
import { SOUNDS, output, speak } from "./synth";
import type { SoundName } from "./synth";
import { DEFENDANT_VOICE, FOREMAN, JUDGE_VOICE, gasp, jurorVoice, lawyerVoice, syllables, witnessVoice } from "./voices";
import type { Voice } from "./voices";

const witnesses = ["Dolores Quigley", "Marcus Webb", "Priya Raman", "Aldous Finch", "Lena Okafor"].map((name, i) => ({ id: `w${i}`, name, role: "witness" }));
const looks = buildLooks(witnesses);
const VOICES: Record<string, [Voice, string]> = {
  "Judge": [JUDGE_VOICE, "Overruled. The witness may answer the question."],
  "You, as the prosecutor": [lawyerVoice("prosecutor", true), "Where were you at a quarter to midnight?"],
  "You, as the defense": [lawyerVoice("defense", true), "Isn't it true that you never saw the glass?"],
  "The AI prosecutor": [lawyerVoice("prosecutor", false), "Ladies and gentlemen, the cameras saw him."],
  "The AI defense": [lawyerVoice("defense", false), "My client did not do this. Listen closely."],
  "The defendant": [DEFENDANT_VOICE, "I left the hotel before any of it happened."],
  ...Object.fromEntries(witnesses.map((w, i) => [`Witness ${i + 1}`, [witnessVoice(w.id, looks, ""), "I saw him take two glasses, yes. But where he went, I couldn't tell you."]])),
  "The jury's foreman": [jurorVoice(FOREMAN), "We find the defendant not guilty."],
};
const REACTIONS: Mood[] = ["surprised", "confused", "annoyed", "sad", "pleased", "thinking"];

let ctx: AudioContext, main: GainNode, stops: (() => void)[] = [];
function start(): number {
  if (!ctx) main = output((ctx = new AudioContext()));
  ctx.resume();
  stops.forEach((s) => s());
  stops = [];
  return ctx.currentTime + 0.05;
}
const talk = (t: number, voice: Voice, words: string, loudness = 1) => {
  const said = syllables(words, LETTERS_PER_SECOND);
  stops.push(speak(ctx, main, t, said, voice, loudness));
  return t + words.length / LETTERS_PER_SECOND;
};

const board = document.getElementById("board")!;
board.style.cssText = "max-width: 720px; margin: 0 auto; padding: 24px 16px 48px";
const add = (parent: Element, tag: string, text: string) => parent.appendChild(Object.assign(document.createElement(tag), { textContent: text }));
function section(title: string) {
  add(board, "h2", title).style.margin = "28px 0 10px";
  const grid = document.createElement("div");
  grid.style.cssText = "display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 8px";
  return board.appendChild(grid);
}
const button = (grid: Element, text: string, go: () => void) => add(grid, "button", text).addEventListener("click", go);

add(board, "h1", "Clanker Court Sounds");
const run = section("A Bit of a Trial");
button(run, "Play a Moment", () => {
  let t = start();
  const by = (who: string, words: string, gap = 0.5, loudness = 1) => { t = talk(t, VOICES[who][0], words, loudness) + gap; };
  by("You, as the prosecutor", "Isn't it true that you watched him carry both drinks upstairs?", 0.4);
  SOUNDS.slam.play(ctx, main, t);
  by("The AI defense", "Objection! Leading the witness.", 0.8, 1.5);
  SOUNDS.gavel.play(ctx, main, t);
  t += 0.35;
  by("Judge", VOICES.Judge[1]);
  by("Witness 1", VOICES["Witness 1"][1], 0.2);
  stops.push(speak(ctx, main, t, gasp("surprised"), jurorVoice(2), 0.6), speak(ctx, main, t + 0.17, gasp("surprised"), jurorVoice(6), 0.6));
});
const voices = section("Voices");
for (const [name, [voice, words]] of Object.entries(VOICES)) button(voices, name, () => talk(start(), voice, words));
const reactions = section("Reactions");
for (const mood of REACTIONS) button(reactions, mood[0].toUpperCase() + mood.slice(1), () => { const t = start(); stops.push(speak(ctx, main, t, gasp(mood), jurorVoice(2), 0.6)); });
const rest = section("Everything Else");
for (const name of Object.keys(SOUNDS) as SoundName[]) button(rest, SOUNDS[name].about, () => { const t = start(); SOUNDS[name].play(ctx, main, t); });

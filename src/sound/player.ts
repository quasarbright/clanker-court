import { create } from "zustand";
import { SOUNDS, output, speak } from "./synth";
import type { SoundName } from "./synth";
import type { Syllable, Voice } from "./voices";

// Plays sounds in the game. Nothing here can stop the game from working: a browser without sound just
// stays quiet.

const STORAGE = "clanker.sound";
export const useSound = create<{ on: boolean; toggle: () => void }>((set, get) => ({
  on: localStorage.getItem(STORAGE) !== "off",
  toggle: () => {
    const on = !get().on;
    localStorage.setItem(STORAGE, on ? "on" : "off");
    set({ on });
    if (main && ctx) main.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.01);
  },
}));

let ctx: AudioContext | null = null, main: GainNode | null = null;

// Browsers only allow sound after a press, and phones take it away again after a call.
function wake() {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      main = output(ctx);
      main.gain.value = useSound.getState().on ? 1 : 0;
    }
    if (ctx.state !== "running" && !document.hidden) ctx.resume().catch(() => {});
  } catch {
    // no sound here
  }
}
const ready = () => !!ctx && ctx.state === "running" && useSound.getState().on && !document.hidden;

export function play(name: SoundName, delay = 0) {
  if (ready()) SOUNDS[name].play(ctx!, main!, ctx!.currentTime + 0.005 + delay);
}

export function say(said: Syllable[], voice: Voice, { delay = 0, loudness = 1 } = {}): () => void {
  return ready() ? speak(ctx!, main!, ctx!.currentTime + 0.005 + delay, said, voice, loudness) : () => {};
}

// Every button taps, except ones that name a sound of their own with data-sound.
function onClick(e: MouseEvent) {
  const button = (e.target as Element).closest?.("button, a");
  // Some presses are ignored on purpose (see Controls), so wait to see what became of this one.
  if (button) setTimeout(() => { if (!e.defaultPrevented) play(((button as HTMLElement).dataset.sound as SoundName) ?? "tap"); });
}

export function startSound() {
  for (const type of ["pointerdown", "pointerup", "keydown"]) window.addEventListener(type, wake, true);
  window.addEventListener("click", onClick, true);
  // A hidden tab goes quiet at once.
  document.addEventListener("visibilitychange", () => (document.hidden ? ctx?.suspend().catch(() => {}) : ctx && wake()));
}

import { create } from "zustand";

// What the player has typed but not sent. It outlives the text box, so opening the case file or a
// failed AI call never loses it.
interface Drafts {
  text: Record<string, string>;
  write: (key: string, text: string) => void;
}
export const useDrafts = create<Drafts>((set) => ({
  text: {},
  write: (key, text) => set((s) => ({ text: { ...s.text, [key]: text } })),
}));

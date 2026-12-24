import { useEffect, useRef } from "react";

const FOCUSABLE = "button:not(:disabled), input, textarea, select, a[href]";

// Keeps the keyboard inside an open popup. Escape closes it, and afterward typing goes back to the
// field the player was in, or Enter goes back to continuing the trial.
export function useDialog(close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const closing = useRef(close);
  useEffect(() => { closing.current = close; }, [close]);
  useEffect(() => {
    const el = ref.current!;
    if (!el.contains(document.activeElement)) el.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return closing.current();
      if (e.key !== "Tab") return;
      const all = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const at = all.indexOf(document.activeElement as HTMLElement);
      const to = e.shiftKey ? (at <= 0 ? all.length - 1 : -1) : at === all.length - 1 || at < 0 ? 0 : -1;
      if (to < 0) return;
      e.preventDefault();
      all[to]?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      (document.activeElement as HTMLElement | null)?.blur();
      if (matchMedia("(pointer: fine)").matches) document.querySelector<HTMLElement>(".ctl textarea")?.focus({ preventScroll: true });
    };
  }, []);
  return ref;
}

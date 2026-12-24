import { useEffect, useLayoutEffect, useState } from "react";
import type { RefObject } from "react";
import type { Rect } from "../courtroom/stage";

// wide: text box along the bottom. narrow: the same on a phone. side: a column on the right, for
// screens that are wide but short, like an unfolded or turned phone.
export type Layout = "wide" | "narrow" | "side";

export interface Screen { w: number; h: number; top: number; layout: Layout; typing: boolean }

function measure(): Screen {
  const v = window.visualViewport;
  // The visual viewport is what's left once a phone's keyboard and toolbars are up. While the
  // page is pinch-zoomed it says something else, so then the plain window size is used.
  const zoomed = !!v && Math.abs(v.scale - 1) > 0.01;
  const w = window.innerWidth;
  const h = v && !zoomed ? Math.min(window.innerHeight, v.height) : window.innerHeight;
  const full = document.documentElement.clientHeight;
  const layout: Layout = w < 700 ? "narrow" : Math.max(h, full) < 600 && w > full ? "side" : "wide";
  return { w, h, top: v && !zoomed ? v.offsetTop : 0, layout, typing: h < (layout === "narrow" ? 480 : layout === "side" ? 400 : 0) };
}

export function useScreen(): Screen {
  const [screen, setScreen] = useState(measure);
  useEffect(() => {
    const update = () => setScreen((s) => {
      const n = measure();
      return JSON.stringify(n) === JSON.stringify(s) ? s : n;
    });
    const v = window.visualViewport;
    window.addEventListener("resize", update);
    v?.addEventListener("resize", update);
    v?.addEventListener("scroll", update);
    return () => {
      window.removeEventListener("resize", update);
      v?.removeEventListener("resize", update);
      v?.removeEventListener("scroll", update);
    };
  }, []);
  return screen;
}

// The part of the picture that's left once the buttons and the text box are on it.
export function useFreeFrame(screen: Screen, hud: RefObject<HTMLElement | null>, box: RefObject<HTMLElement | null>): Rect | null {
  const [frame, setFrame] = useState<Rect | null>(null);
  const { w, h, layout, typing } = screen;
  useLayoutEffect(() => {
    const b = box.current!;
    const update = () => {
      const top = layout === "wide" ? 24 : typing ? 6 : hud.current!.offsetTop + hud.current!.offsetHeight + 4;
      const next: Rect = layout === "side"
        ? { x: 0, y: top, w: b.offsetLeft, h: h - top }
        : { x: 0, y: top, w, h: Math.max(60, b.offsetTop - top) };
      setFrame((f) => (JSON.stringify(f) === JSON.stringify(next) ? f : next));
    };
    update();
    const o = new ResizeObserver(update);
    o.observe(b);
    return () => o.disconnect();
  }, [w, h, layout, typing, hud, box]);
  return frame;
}

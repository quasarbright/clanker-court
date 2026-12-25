import { useEffect, useRef, useState } from "react";
import type { Looks } from "../game/looks";
import type { Role } from "../game/types";
import { loadSteps } from "../courtroom/load";
import type { Rect } from "../courtroom/stage";
import type { Scene, Spot, Steps } from "../courtroom/steps";

interface Props {
  scene: Scene;
  frame: Rect | null; // the part of the screen the controls don't cover
  looks: Looks;
  onSpots: (spots: Spot[]) => void;
  onPortraits: (p: Record<string, string>) => void;
  onPick: (role: Role) => void;
  onFail: () => void;
}

// The courthouse steps. Every screen works without the picture, so if the browser can't draw 3D
// the player gets a plain sky.
export function Courthouse({ scene, frame, looks, onSpots, onPortraits, onPick, onFail }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [steps, setSteps] = useState<Steps | null>(null);
  const [size, setSize] = useState("");

  useEffect(() => {
    let made: Steps | null = null, gone = false;
    const el = canvas.current!;
    const sizes = new ResizeObserver(() => {
      made?.resize(el.clientWidth, el.clientHeight);
      setSize(`${el.clientWidth}x${el.clientHeight}`);
    });
    loadSteps()
      .then(({ Steps }) => {
        if (gone) return;
        made = new Steps(el);
        made.resize(el.clientWidth, el.clientHeight);
        sizes.observe(el);
        setSteps(made);
      })
      .catch((e) => {
        console.error("The 3D courthouse couldn't start.", e);
        if (!gone) onFail();
      });
    return () => {
      gone = true;
      sizes.disconnect();
      made?.destroy();
    };
  }, [onFail]);

  const looksKey = JSON.stringify(looks), sceneKey = JSON.stringify(scene), frameKey = JSON.stringify(frame);
  useEffect(() => {
    if (!steps) return;
    const all = Object.entries(JSON.parse(looksKey) as Looks);
    if (all.length) onPortraits(Object.fromEntries(all.map(([id, look]) => [id, steps.portrait(look)])));
  }, [steps, looksKey, onPortraits]);

  useEffect(() => {
    const f = JSON.parse(frameKey) as Rect | null;
    if (steps && f) onSpots(steps.show(JSON.parse(sceneKey) as Scene, JSON.parse(looksKey) as Looks, f));
  }, [steps, sceneKey, frameKey, looksKey, size, onSpots]);

  // Clicking a lawyer picks their side. The buttons under them do the same for the keyboard.
  const at = (e: React.MouseEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return steps?.hit(e.clientX - r.left, e.clientY - r.top) ?? null;
  };
  return (
    <canvas
      ref={canvas}
      className={`courtroom${steps ? " ready" : ""}`}
      aria-hidden="true"
      onClick={(e) => { const role = at(e); if (role) onPick(role); }}
      onMouseMove={(e) => { canvas.current!.style.cursor = at(e) ? "pointer" : ""; }}
    />
  );
}

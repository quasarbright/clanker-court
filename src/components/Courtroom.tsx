import { useEffect, useRef, useState } from "react";
import type { Looks } from "../game/looks";
import type { Lawyer, Shot } from "../courtroom/direct";
import { lawyerCharacter } from "../courtroom/characters";
import { loadStage } from "../courtroom/load";
import { play } from "../sound/player";
import type { Rect, Stage } from "../courtroom/stage";

interface Props {
  shot: Shot;
  frame: Rect | null; // the part of the screen the controls don't cover
  talking: boolean;
  humans: Record<Lawyer, boolean>; // the lawyers played by people
  looks: Looks;
  defendantId: string;
  onPortraits: (p: Record<string, string>) => void;
}

// The 3D picture. The game is fully playable without it, so if the browser can't draw 3D the
// player gets a plain wall behind the text.
export function Courtroom({ shot, frame, talking, humans, looks, defendantId, onPortraits }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [stage, setStage] = useState<Stage | null>(null);
  const [failed, setFailed] = useState(false);
  const ruling = failed && !!shot.gavel;
  useEffect(() => { if (ruling) play("gavel", 0.3); }, [ruling]);

  const { prosecutor, defense } = humans;
  useEffect(() => {
    let made: Stage | null = null, gone = false;
    const el = canvas.current!;
    const sizes = new ResizeObserver(() => made?.resize(el.clientWidth, el.clientHeight));
    loadStage()
      .then(({ Stage }) => {
        if (gone) return;
        made = new Stage(el, { prosecutor: lawyerCharacter("prosecutor", prosecutor), defense: lawyerCharacter("defense", defense) });
        made.onGavel = () => play("gavel");
        made.resize(el.clientWidth, el.clientHeight);
        sizes.observe(el);
        setStage(made);
      })
      .catch((e) => {
        console.error("The 3D courtroom couldn't start.", e);
        if (!gone) setFailed(true);
      });
    return () => {
      gone = true;
      sizes.disconnect();
      made?.destroy();
    };
  }, [prosecutor, defense]);

  const looksKey = JSON.stringify(looks);
  useEffect(() => {
    if (!stage) return;
    const parsed = JSON.parse(looksKey) as Looks;
    stage.setCase(parsed, defendantId);
    const portraits: Record<string, string> = { [defendantId]: stage.portrait("defendant") };
    for (const [id, look] of Object.entries(parsed)) portraits[id] = stage.portrait(look);
    onPortraits(portraits);
  }, [stage, looksKey, defendantId, onPortraits]);

  const { x, y, w, h } = frame ?? { x: 0, y: 0, w: 0, h: 0 };
  useEffect(() => {
    if (stage && w > 0 && h > 0) stage.setFrame({ x, y, w, h });
  }, [stage, x, y, w, h]);

  const shotKey = JSON.stringify(shot);
  useEffect(() => {
    stage?.show(JSON.parse(shotKey) as Shot);
  }, [stage, shotKey, looksKey]);

  useEffect(() => {
    stage?.setTalking(talking);
  }, [stage, talking, shotKey]);

  return <canvas ref={canvas} className={`courtroom${stage ? " ready" : ""}`} aria-hidden="true" />;
}

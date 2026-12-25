// A page for looking at the courtroom's parts while working on them. It's only served by
// `npm run dev`, at /clanker-court/gallery.html, and isn't part of the built game.
//   ?parts            every hat, prop, extra and head
//   ?parts=beanie,mop only these
//   ?shot=<name>      one moment, on the real stage (names below)
//   &hat= &prop= &extra= &head= &color=   change the witness
//   &box=<px>         how much of the bottom the text box covers
import { EXTRAS, HATS, HUGS, PROPS, WITNESS_COLORS, WITNESS_HEADS } from "../game/looks";
import type { Look } from "../game/looks";
import type { Shot } from "./direct";
import { Stage } from "./stage";
import { DEFENSE, FACES, PAIRS, PROSECUTOR } from "./characters";
import type { FaceName, Pose } from "./characters";
import { Robot } from "./robot";

const q = new URLSearchParams(location.search);
const janitor: Look = { head: "egg", color: "#4fae9b", hat: "scarf", prop: "mop", extra: "none" };
const look = { ...janitor, ...Object.fromEntries(q) } as Look;

const none = { witnessId: "w", examiner: null, addressing: null, faces: {}, poses: {}, talking: null };
const byProsecutor = { ...none, examiner: "prosecutor" as const }, byDefense = { ...none, examiner: "defense" as const };
const shots: Record<string, Shot> = {
  question: { ...byProsecutor, view: "exam", faces: { prosecutor: "talk", witness: "worried" } },
  defenseAsks: { ...byDefense, view: "exam", faces: { defense: "talk" } },
  answer: { ...byProsecutor, view: "witness", faces: { witness: "worriedTalk" } },
  answerStern: { ...byProsecutor, view: "witness", faces: { witness: "sternTalk" } },
  answerDefense: { ...byDefense, view: "witness", faces: { witness: "talk" } },
  thinking: { ...byProsecutor, view: "witness", faces: { witness: "think" } },
  objection: { ...byProsecutor, view: "defense", faces: { defense: "shout", defendant: "shock" }, poses: { defense: "point" } },
  prosecutorObjects: { ...byDefense, view: "prosecutor", faces: { prosecutor: "shout" }, poses: { prosecutor: "point" } },
  ruling: { ...byProsecutor, view: "judge", faces: { judge: "talk" } },
  verdict: { ...none, witnessId: null, view: "jury", faces: { jury: "talk" }, foremanStands: true },
  deliberating: { ...none, witnessId: null, view: "jury", juryTalks: true },
  opening: { ...none, witnessId: null, view: "statement", addressing: "prosecutor", faces: { prosecutor: "talk" } },
  openingClose: { ...none, witnessId: null, view: "address", addressing: "prosecutor", faces: { prosecutor: "talk" } },
  defenseOpening: { ...none, witnessId: null, view: "statement", addressing: "defense", faces: { defense: "talk" } },
  defenseOpeningClose: { ...none, witnessId: null, view: "address", addressing: "defense", faces: { defense: "talk" } },
  defendantTestifies: { ...byDefense, witnessId: "d", view: "witness", faces: { witness: "talk" } },
  defendantAsked: { ...byProsecutor, witnessId: "d", view: "exam", faces: { prosecutor: "talk" } },
  wide: { ...byProsecutor, view: "wide" },
  empty: { ...none, witnessId: null, view: "wide" },
};

const canvas = document.createElement("canvas");
canvas.id = "stage";
document.body.append(canvas);
const pair = PAIRS[q.get("pair") ?? ""];
const stage = new Stage(canvas, pair);
stage.setCase({ w: look }, "d");
stage.resize(innerWidth, innerHeight);

if (q.has("parts")) {
  const only = q.get("parts")?.split(",").filter(Boolean) ?? []; // ?parts=beanie,mop
  stage.setFrame({ x: 0, y: 0, w: innerWidth, h: innerHeight });
  const grid = document.createElement("div");
  grid.id = "parts";
  const add = (name: string, l: Look, holding = false) => {
    if (only.length && !only.includes(name.split(",")[0])) return;
    const f = document.createElement("figure"), img = new Image();
    img.src = stage.portrait(l, 330, holding);
    f.append(img, name);
    grid.append(f);
  };
  const plain: Look = { head: "cube", color: "#7fae5a", hat: "none", prop: "none", extra: "none" };
  WITNESS_HEADS.forEach((head) => add(head, { ...plain, head }));
  HATS.slice(1).forEach((hat) => (HUGS[hat] ?? WITNESS_HEADS).forEach((head, i) => add(`${hat}, ${head}`, { ...plain, hat, head, color: WITNESS_COLORS[i] })));
  EXTRAS.forEach((extra) => add(extra, { ...plain, extra }));
  PROPS.slice(1).forEach((prop) => add(prop, { ...plain, prop, head: "can", color: "#4fae9b" }, true));
  canvas.remove();
  document.body.append(grid);
} else if (q.has("lineup")) {
  // Turnarounds: ?pair=a&lineup=0,0.8,1.57,3.14&who=prosecutor,defense,robot&pose=desk&face=talk
  canvas.remove();
  const out = document.createElement("canvas");
  document.body.append(out);
  out.id = "stage";
  const cast = { prosecutor: pair?.prosecutor ?? PROSECUTOR, defense: pair?.defense ?? DEFENSE, robotProsecutor: PROSECUTOR, robotDefense: DEFENSE };
  const list: Robot[] = [];
  for (const who of (q.get("who") ?? "prosecutor,defense").split(",") as (keyof typeof cast)[]) {
    for (const yaw of (q.get("lineup") || "0").split(",").map(Number)) {
      const r = new Robot(cast[who], { pointsLeft: who.toLowerCase().includes("defense") });
      r.setPose((q.get("pose") ?? "rest") as Pose);
      if ((q.get("face") ?? "") in FACES) r.setFace(q.get("face") as FaceName);
      r.root.rotation.y = yaw;
      list.push(r);
    }
  }
  stage.lineup(out, list, Number(q.get("gap") ?? 1.7), Number(q.get("y") ?? 1.5), Number(q.get("h") ?? 3.6), innerWidth, innerHeight);
} else {
  const box = Number(q.get("box") ?? 212), top = innerWidth < 600 ? 56 : 24;
  stage.setFrame({ x: 0, y: top, w: innerWidth, h: innerHeight - box - top });
  stage.show(shots[q.get("shot") ?? "question"]);
}
Object.assign(window, { stage, shots, ready: true });

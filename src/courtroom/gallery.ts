// A page for looking at the courtroom's parts while working on them. It's only served by
// `npm run dev`, at /clanker-court/gallery.html, and isn't part of the built game.
//   ?parts            every hat, prop, extra and head
//   ?parts=beanie,mop only these
//   &turn=1.2 &above=0.5   the same, turned and seen from above, to check that hats fit
//   ?shot=<name>      one moment, on the real stage (names below)
//   ?lineup=0,1.57    the lawyers standing in a row, turned by these angles
//   &who= &pose= &face= &gap= &y= &h=   for the lineup: who, doing what, and how it's framed
//   ?faces            every face, on a few characters, each drawn twice
//   ?faces=confused   only these
//   ?holding          everyone who carries something, with what they carry (&only=mop,folder)
//   &humans=prosecutor,defense   which lawyers are people
//   &hat= &prop= &extra= &head= &color=   change the witness
//   &box=<px>         how much of the bottom the text box covers
import { EXTRAS, HATS, HUGS, PROPS, WITNESS_COLORS, WITNESS_HEADS } from "../game/looks";
import type { Look } from "../game/looks";
import type { Lawyer, Shot } from "./direct";
import { Stage } from "./stage";
import { FACES, JUDGE, JURORS, lawyerCharacter, witnessCharacter } from "./characters";
import type { Character, FaceName, Pose } from "./characters";
import { Robot } from "./robot";

const q = new URLSearchParams(location.search);
const janitor: Look = { head: "egg", color: "#4fae9b", hat: "scarf", prop: "mop", extra: "none" };
const look = { ...janitor, ...Object.fromEntries(q) } as Look;

const none = { witnessId: "w", examiner: null, addressing: null, faces: {}, poses: {}, talking: null };
const byProsecutor = { ...none, examiner: "prosecutor" as const }, byDefense = { ...none, examiner: "defense" as const };
const shots: Record<string, Shot> = {
  question: { ...byProsecutor, view: "exam", faces: { prosecutor: "talk", witness: "confused" } },
  defenseAsks: { ...byDefense, view: "exam", faces: { defense: "talk" } },
  answer: { ...byProsecutor, view: "witness", faces: { witness: "scaredTalk" } },
  answerStern: { ...byProsecutor, view: "witness", faces: { witness: "annoyedTalk" } },
  answerSurprised: { ...byProsecutor, view: "witness", faces: { witness: "surprised" } },
  answerDefense: { ...byDefense, view: "witness", faces: { witness: "talk" } },
  thinking: { ...byProsecutor, view: "witness", faces: { witness: "think" } },
  objection: { ...byProsecutor, view: "defense", faces: { defense: "shout" }, poses: { defense: "point" } },
  prosecutorObjects: { ...byDefense, view: "prosecutor", faces: { prosecutor: "shout" }, poses: { prosecutor: "point" } },
  ruling: { ...byProsecutor, view: "judge", faces: { judge: "talk" } },
  judgeReacts: { ...byProsecutor, view: "judge", faces: { judge: "surprised" } },
  lawyerReacts: { ...byProsecutor, view: "defense", faces: { defense: "confused" } },
  juryReacts: { ...byProsecutor, view: "jury", jurorFaces: { 2: "surprised", 5: "surprised" } },
  juryConfused: { ...byProsecutor, view: "jury", jurorFaces: { 1: "confused", 6: "confused" } },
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

// The same small differences every time, so two pictures can be compared.
let seed = Number(q.get("seed") ?? 1);
Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

const canvas = document.createElement("canvas");
canvas.id = "stage";
document.body.append(canvas);
const isHuman = (side: Lawyer) => (q.get("humans") ?? "").includes(side);
const stage = new Stage(canvas, {
  prosecutor: lawyerCharacter("prosecutor", isHuman("prosecutor")), defense: lawyerCharacter("defense", isHuman("defense")),
});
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
    img.src = stage.portrait(l, 330, holding, Number(q.get("turn") ?? -0.28), Number(q.get("above") ?? 0));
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
} else if (q.has("faces")) {
  const only = q.get("faces")?.split(",").filter(Boolean) ?? [];
  const cast: [Character, number][] = [
    [witnessCharacter({ ...look, hat: "none" }), 2], [JURORS[0], 2], [JUDGE, 1], [lawyerCharacter("prosecutor", false), 1],
    [lawyerCharacter("defense", false), 1], [lawyerCharacter("prosecutor", true), 1], [lawyerCharacter("defense", true), 1],
  ];
  const grid = document.createElement("div");
  grid.id = "faces";
  for (const name of Object.keys(FACES) as FaceName[]) {
    if (only.length && !only.includes(name)) continue;
    const f = document.createElement("figure"), out = document.createElement("canvas");
    const list = cast.flatMap(([c, n]) => Array.from({ length: n }, () => {
      const r = new Robot(c, { arms: false });
      r.setFace(name);
      r.lean = r.leaning;
      return r;
    }));
    // Everyone faces the camera, which is close.
    list.forEach((r, i) => { r.root.rotation.y = -Math.atan(((i - (list.length - 1) / 2) * 1.42) / 6.2); });
    stage.lineup(out, list, 1.42, 1.95, 2.2, 1280, 216);
    list.forEach((r) => r.dispose());
    f.append(out, name);
    grid.append(f);
  }
  canvas.remove();
  document.body.append(grid);
} else if (q.has("holding")) {
  canvas.remove();
  const out = document.createElement("canvas");
  document.body.append(out);
  out.id = "stage";
  const list: Robot[] = [], yaws = (q.get("holding") || "0").split(",").map(Number), only = q.get("only")?.split(",");
  const add = (name: string, c: Character, pose: Pose) => {
    if (only && !only.includes(name)) return;
    for (const yaw of yaws) {
      const r = new Robot(c);
      r.setPose(pose);
      r.root.rotation.y = yaw;
      list.push(r);
    }
  };
  for (const human of [true, false]) {
    for (const side of ["prosecutor", "defense"] as const) add(side, lawyerCharacter(side, human), "hang");
    add("folder", lawyerCharacter("prosecutor", human), "stand");
  }
  PROPS.slice(1).forEach((prop) => add(prop, witnessCharacter({ ...janitor, hat: "none", prop }), "hold"));
  add("gavel", JUDGE, "gavel");
  stage.lineup(out, list, Number(q.get("gap") ?? 2), Number(q.get("y") ?? 1.65), Number(q.get("h") ?? 3.9), innerWidth, innerHeight);
} else if (q.has("lineup")) {
  canvas.remove();
  const out = document.createElement("canvas");
  document.body.append(out);
  out.id = "stage";
  const list: Robot[] = [];
  for (const who of (q.get("who") ?? "prosecutor,defense").split(",") as Lawyer[]) {
    for (const yaw of (q.get("lineup") || "0").split(",").map(Number)) {
      const r = new Robot(lawyerCharacter(who, isHuman(who)), { pointsLeft: who === "defense" });
      r.setPose((q.get("pose") ?? "rest") as Pose);
      if ((q.get("face") ?? "") in FACES) r.setFace(q.get("face") as FaceName);
      r.root.rotation.y = yaw;
      list.push(r);
    }
  }
  stage.lineup(out, list, Number(q.get("gap") ?? 1.7), Number(q.get("y") ?? 1.65), Number(q.get("h") ?? 3.9), innerWidth, innerHeight);
} else {
  const box = Number(q.get("box") ?? 212), top = innerWidth < 600 ? 56 : 24;
  stage.setFrame({ x: 0, y: top, w: innerWidth, h: innerHeight - box - top });
  stage.show(shots[q.get("shot") ?? "question"]);
}
Object.assign(window, { stage, shots, ready: true });

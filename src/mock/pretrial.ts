// Mocks of the screens before the trial, in three directions. Only served by `npm run dev`:
//   pretrial-mock.html?dir=courtroom|office|steps&screen=home|setup|file[&role=prosecutor]
//   pretrial-mock.html?screen=verdict
import "@fontsource/zilla-slab/latin-500.css";
import "@fontsource/zilla-slab/latin-600.css";
import "@fontsource/zilla-slab/latin-700.css";
import "../index.css";
import "./pretrial.css";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { Vec } from "../courtroom/bake";
import { DEFENDANT, DEFENSE, JUDGE, JURORS, PROSECUTOR, witnessCharacter } from "../courtroom/characters";
import type { Character, FaceName, Pose } from "../courtroom/characters";
import { Robot } from "../courtroom/robot";
import type { RobotOptions } from "../courtroom/robot";
import { JURY_BOX, buildRoom } from "../courtroom/room";
import { buildLooks } from "../game/looks";
import { DESK, FOLDER_Z, TOP, clouds, courthouse, office } from "./places";

const q = new URLSearchParams(location.search);
const dir = q.get("dir") ?? "courtroom", screen = q.get("screen") ?? "home", role = q.get("role") ?? "defense";
const phone = innerWidth < 600;
document.documentElement.className = `${phone ? "phone" : "wide"} dir-${dir} ${screen}`;

// ---- A made-up case, as long as the real ones get ----

const FILE = {
  title: "The Harlow Hotel Poisoning",
  charge: "Murder in the First Degree",
  summary: "Victor Grant, 54, owner of the Harlow Hotel, was found dead in room 412 shortly after midnight. The medical examiner found aconite in his system. His business partner, John Doe, was the last person seen entering the room.",
  facts: [
    "John Doe entered room 412 at 10:47 PM carrying two drinks.",
    "The hallway camera shows nobody else entering before midnight.",
    "Grant and Doe argued about selling the hotel that afternoon.",
    "The room door was locked from the inside when staff arrived.",
    "Both glasses were washed before police reached the scene.",
  ],
  questions: [
    "Who washed the glasses?",
    "The hallway camera was offline for eleven minutes. Why?",
    "Where did the aconite come from?",
  ],
  evidence: [
    ["Glass vial", "Found under the bathroom sink. Traces of aconite, no usable prints."],
    ["Hallway camera footage", "Covers the fourth floor, with a gap from 11:20 to 11:31 PM."],
    ["Threatening email", "Sent to Grant from a hotel computer two days earlier."],
    ["Bar receipt", "Two whiskeys charged to John Doe's room at 10:39 PM."],
  ],
  witnesses: [
    { id: "a", name: "Dolores Quigley", role: "hotel bartender" },
    { id: "b", name: "Marcus Webb", role: "night security guard" },
    { id: "c", name: "Dr. Elaine Porter", role: "medical examiner" },
    { id: "d", name: "Rosa Delgado", role: "hotel maid" },
    { id: "e", name: "Henry Grant", role: "the victim's brother" },
  ],
};
const SUGGESTIONS = [
  "Murder", "Manslaughter", "Poisoning", "Arson", "Kidnapping", "Blackmail / extortion",
  "Fraud / embezzlement", "Theft / heist", "Forgery / counterfeiting", "Sabotage", "Hit and run", "Assault",
];
const looks = buildLooks(FILE.witnesses, {
  a: { extra: "bowTie" }, b: { extra: "none" }, c: { extra: "none" }, d: { extra: "pearls" }, e: { extra: "mustache" },
});

// ---- The scene ----

await Promise.all([document.fonts.load('700 40px "Zilla Slab"'), document.fonts.load('500 16px "Zilla Slab"'), document.fonts.load('600 16px "Zilla Slab"')]);

const canvas = document.querySelector<HTMLCanvasElement>("#stage")!;
const ui = document.querySelector<HTMLDivElement>("#ui")!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 0.86;
renderer.setPixelRatio(devicePixelRatio);
renderer.setSize(innerWidth, innerHeight, false);

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1, 0.1, 160);
const gen = new THREE.PMREMGenerator(renderer);
scene.environment = gen.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.36;

function sun(from: Vec, at: Vec, reach: number, power = 2.45) {
  const l = new THREE.DirectionalLight("#fff8ec", power);
  l.position.set(...from);
  l.target.position.set(...at);
  l.castShadow = true;
  l.shadow.mapSize.setScalar(4096);
  Object.assign(l.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 60 });
  l.shadow.bias = -0.0004;
  l.shadow.normalBias = 0.025;
  l.shadow.radius = 3;
  scene.add(l, l.target);
}
function fill(from: Vec, power: number) {
  const l = new THREE.DirectionalLight("#fff3df", power);
  l.position.set(...from);
  scene.add(l);
}

interface Spot { at: Vec; yaw?: number; scale?: number; face?: FaceName; pose?: Pose; opts?: RobotOptions; head?: [number, number] }
function put(c: Character, s: Spot) {
  const r = new Robot(c, s.opts);
  r.root.position.set(...s.at);
  r.root.rotation.y = s.yaw ?? 0;
  r.root.scale.setScalar(s.scale ?? 1);
  if (s.face) r.setFace(s.face);
  if (s.pose && s.opts?.arms !== false) r.setPose(s.pose);
  if (s.head) r.turnHead(...s.head);
  scene.add(r.root);
  return r;
}
const holds = (i: number): Pose => {
  const p = looks[FILE.witnesses[i].id].prop;
  return ["none", "stethoscope", "lanyard"].includes(p) ? "rest" : "hold";
};

function courtroom(people: "all" | "jury" | "none") {
  scene.background = new THREE.Color("#e9dcc0");
  scene.add(new THREE.HemisphereLight("#fff6e6", "#a77c52", 0.75), buildRoom());
  sun([-4.5, 10, 8.5], [0.6, 0, -1], 10);
  fill([1, 5, -9], 0.9);
  fill([8, 5, 5], 0.75);
  if (people !== "jury") put(JUDGE, { at: [0, 1.12, -3.45], scale: 1.2, pose: "gavel", opts: { legs: false }, head: [0, 0.08] });
  if (people === "all") {
    put(PROSECUTOR, { at: [-4.25, 0, 2.9], yaw: 0.75, scale: 1.06, pose: "desk" });
    put(DEFENSE, { at: [4.1, 0, 1.25], yaw: -0.7, scale: 1.04, pose: "desk" });
    put(DEFENDANT, { at: [5.2, -0.3, 2.2], yaw: -0.75, scale: 0.95, opts: { seated: true } });
  }
  const g = new THREE.Group();
  g.position.set(...JURY_BOX.position);
  g.rotation.y = JURY_BOX.yaw;
  scene.add(g);
  JURORS.forEach((c, i) => {
    const back = i >= 4, j = new Robot(c, { legs: false, arms: false });
    j.root.position.set(-1.7 + (i % 4) * 1.04 + (back ? 0.28 : 0), back ? 1 : 0.22, back ? -1.05 : -0.02);
    j.root.scale.setScalar(0.84);
    j.turnHead(0.18);
    g.add(j.root);
  });
}
function outdoors() {
  scene.background = new THREE.Color("#b9dbea");
  scene.fog = new THREE.Fog("#cfe3e6", 45, 110);
  scene.add(new THREE.HemisphereLight("#eef7ff", "#b9a37c", 0.95), courthouse(), clouds());
  sun([-9, 15, 14], [0, 2, 0], 17, 2.6);
  fill([10, 5, 12], 0.5);
}
function indoors(open: [number, number] | null) {
  scene.background = new THREE.Color("#e9dcc0");
  scene.add(new THREE.HemisphereLight("#fff6e6", "#a77c52", 0.8), office(open));
  sun([-5, 9, 7.5], [0, 0, 0], 8);
  fill([6, 4, 6], 0.55);
}

interface View { from: Vec; at: Vec; fit: [number, number] }
let view: View;
// The two lawyers, so a name can sit under each.
const choices: { role: string; name: string; at: Vec }[] = [];

function lawyers(p: Spot, d: Spot, namesAt: [Vec, Vec]) {
  const mine = (r: string): Partial<Spot> => (screen === "setup" && role === r ? { face: "pleased" } : {});
  put(PROSECUTOR, { scale: 1.06, ...p, ...mine("prosecutor") });
  put(DEFENSE, { scale: 1.04, ...d, ...mine("defense") });
  choices.push({ role: "prosecutor", name: "Prosecutor", at: namesAt[0] }, { role: "defense", name: "Defense Attorney", at: namesAt[1] });
}
const step = (r: string) => (screen === "setup" && role === r ? 0.55 : 0); // the picked one comes forward

if (screen === "verdict") {
  courtroom("jury");
  view = { from: [-1.85, 3.75, 1.5], at: [-4.95, 2.72, -2.2], fit: [4.7, 3.0] };
} else if (dir === "courtroom") {
  if (screen === "setup") {
    courtroom("none");
    lawyers(
      { at: [-1.25, 0, 1.6 + step("prosecutor")], yaw: 0.16, pose: "rest" },
      { at: [1.25, 0, 1.6 + step("defense")], yaw: -0.16, pose: "rest" },
      [[-1.25, 0, 2.2], [1.25, 0, 2.2]],
    );
    view = { from: [0, 2.9, 9.2], at: [0, 1.62, 1.4], fit: phone ? [4.6, 4.1] : [6, 4.0] };
  } else {
    courtroom("all");
    view = { from: [0, 6.1, 10.6], at: [0, 1.75, -1.3], fit: [14.6, 6.3] };
    if (screen === "home") view = phone ? { from: [0, 4.3, 9.4], at: [0, 2.75, -2.6], fit: [6.4, 5.2] } : { from: [0, 6.1, 11.4], at: [0, 2.7, -1.3], fit: [14.6, 7.6] };
    if (!phone && screen === "file") view = { from: [0.4, 4.3, 8.4], at: [0, 2.6, -2.6], fit: [5.6, 5.2] };
    if (phone && screen === "file") view = { from: [0, 4.3, 8.4], at: [0, 3.0, -2.6], fit: [5.4, 2.6] };
  }
} else if (dir === "steps") {
  outdoors();
  if (screen === "file") {
    const xs = phone ? [-2.7, -1.35, 0, 1.35, 2.7] : [-3.3, -1.65, 0, 1.65, 3.3];
    FILE.witnesses.forEach((w, i) => {
      const back = i % 2 === 1;
      put(witnessCharacter(looks[w.id]), { at: [xs[i], back ? 0.8 : 0, back ? 3.0 : 5.2], yaw: -xs[i] * 0.06, pose: holds(i) });
    });
    view = phone ? { from: [0, 2.6, 15], at: [0, 1.75, 4.6], fit: [8.3, 3.7] } : { from: [0, 2.6, 16], at: [0, 2.75, 3], fit: [12.4, 7] };
  } else {
    const x = screen === "setup" ? 1.45 : phone ? 1.7 : 3.1, z = screen === "setup" ? 6.4 : 5.4;
    lawyers(
      { at: [-x, 0, z + step("prosecutor")], yaw: 0.2, pose: "rest" },
      { at: [x, 0, z + step("defense")], yaw: -0.2, pose: "rest" },
      [[-x, 0, z + 0.6], [x, 0, z + 0.6]],
    );
    view = screen === "setup"
      ? { from: [0, 1.9, 14.5], at: [0, 1.65, 6], fit: phone ? [5.2, 4.3] : [7, 4.1] }
      : phone ? { from: [0, 2.2, 27], at: [0, 4.9, 0], fit: [12.6, 11.5] } : { from: [0, 2.2, 22], at: [0, 5.0, 0], fit: [20, 12.6] };
  }
} else {
  if (screen === "file") {
    indoors(phone ? [1.62, 2.5] : [3.6, 2.42]);
    view = { from: [0, DESK + 7, FOLDER_Z + 0.01], at: [0, DESK, FOLDER_Z], fit: phone ? [1.72, 2.72] : [4.5, 2.66] };
  } else {
    indoors(null);
    lawyers(
      { at: [-1.3, 0, -1.35 + step("prosecutor") * 0.3], yaw: 0.2, pose: "desk" },
      { at: [1.3, 0, -1.35 + step("defense") * 0.3], yaw: -0.2, pose: "desk" },
      [[-1.3, 0.62, 2.3], [1.3, 0.62, 2.3]],
    );
    view = screen === "setup"
      ? { from: [0, 3.1, 8], at: [0, 1.75, 0], fit: phone ? [4.9, 3.7] : [6.8, 3.7] }
      : phone ? { from: [0, 3.3, 9.5], at: [0, 2.6, 0], fit: [5.6, 4.9] } : { from: [0, 3.3, 9.5], at: [0, 2.7, 0], fit: [11, 5.2] };
  }
}
void TOP;

// ---- The words and controls ----

const title = `<h1 class="title${dir === "steps" ? " sr-only" : ""}">Clanker Court</h1>`;
const list = (xs: string[]) => `<ul class="facts">${xs.map((x) => `<li>${x}</li>`).join("")}</ul>`;
const portraits: Record<string, string> = {};
const intro = `<header><div><span class="muted">Police case file</span><h2>${FILE.title}</h2><p>Charge against John Doe: <b>${FILE.charge}</b></p></div></header><p>${FILE.summary}</p>`;
const facts = `<h3>Established facts</h3>${list(FILE.facts)}`;
const questions = `<h3>Open questions</h3>${list(FILE.questions)}`;
const evidence = `<h3>Evidence</h3><dl>${FILE.evidence.map(([n, d]) => `<div><dt>${n}</dt><dd>${d}</dd></div>`).join("")}</dl>`;
const people = () => `<h3>Witnesses available</h3><div class="people">${FILE.witnesses.map((w) => `<figure><img src="${portraits[w.id]}" alt=""><figcaption><b>${w.name}</b><span>${w.role}</span></figcaption></figure>`).join("")}</div>`;
const begin = `<div class="begin"><p>You are the <b>${role}</b>.</p><button class="primary">Begin Trial</button></div>`;

function markup() {
  const hud = `<div class="hud">${screen === "home" ? "" : `<div class="chip"><b>${screen === "setup" ? "Clanker Court" : screen === "verdict" ? "The Harlow Hotel Poisoning" : "Clanker Court"}</b></div>`}<button class="settings-button">Settings</button></div>`;
  if (screen === "home") return `${hud}${title}
    <section class="box menu">
      <p>You're the attorney. The witnesses, opposing counsel, judge and jury are all AI. Generate a case and take it to trial.</p>
      <div class="ctl ctl-pair"><button class="primary">Solo, Against AI</button><button>Host a Multiplayer Game</button></div>
    </section>
    <footer class="by">Made by <a href="/">Mike Delmonaco</a></footer>`;
  if (screen === "setup") return `${hud}
    ${choices.map((c) => `<button class="plate${c.role === role ? " on" : ""}" data-role="${c.role}"><i></i>${c.name}</button>`).join("")}
    <section class="box form">
      <p class="hint">${role === "prosecutor" ? "You open first, call your witnesses first, and bear the burden of proof." : "You open second and present your case after the prosecution rests."}</p>
      <label>Case idea (optional)</label>
      <input type="text" placeholder="${phone ? "Leave blank for a surprise" : "Leave blank for a surprise, or describe what you want..."}">
      <div class="ideas">${SUGGESTIONS.map((s) => `<button class="small">${s}</button>`).join("")}</div>
      <div class="ctl"><button>Back</button><button class="primary">Generate Case</button></div>
    </section>`;
  if (screen === "verdict") return `${hud}
    <section class="paper sheet1"><header><div><span class="muted">Verdict</span><h2>Not Guilty</h2><p>You were the <b>defense</b>. <b>You won the case.</b></p></div></header>
    <p>The jury could not get past the eleven missing minutes on the hallway camera, and nobody could put the vial in John Doe's hands.</p>
    <h3>What really happened</h3><p>Henry Grant poisoned his brother's whiskey at the bar before John Doe carried it upstairs, then washed the glasses while the camera was off.</p>
    <h3>Timeline</h3>${list(["10:31 PM. Henry Grant visits the bar while Dolores Quigley is in the back.", "10:47 PM. John Doe brings both drinks to room 412.", "11:20 PM. Henry Grant turns off the hallway camera from the office."])}</section>
    <div class="begin"><button>Transcript</button><button class="primary">New Case</button></div>`;
  if (dir === "office") return `${hud}<section class="folder">${phone
    ? `<div class="paper">${intro}${facts}${questions}${people()}${evidence}</div>`
    : `<div class="paper">${intro}${facts}${questions}</div><div class="paper">${people()}${evidence}</div>`}</section>${begin}`;
  if (dir === "steps") return `${hud}<section class="paper beside">${intro}${facts}${questions}${evidence}${phone ? people() : ""}</section>
    ${FILE.witnesses.map((w, i) => `<div class="tagname" data-i="${i}"><b>${w.name}</b><span>${w.role}</span></div>`).join("")}${begin}`;
  return `${hud}<section class="paper sheet1 right">${intro}<div class="cols"><div>${facts}${questions}</div><div>${evidence}</div></div>${people()}</section>${begin}`;
}

// ---- Drawing ----

interface Rect { x: number; y: number; w: number; h: number }
function aim(v: View, f: Rect) {
  const W = innerWidth, H = innerHeight, from = new THREE.Vector3(...v.from), at = new THREE.Vector3(...v.at);
  const d = from.distanceTo(at);
  const half = Math.max((v.fit[1] * H) / (f.h * 2 * d), (v.fit[0] * H) / (f.w * 2 * d));
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(half));
  camera.aspect = W / H;
  camera.position.copy(from);
  camera.lookAt(at);
  camera.setViewOffset(W, H, W / 2 - (f.x + f.w / 2), H / 2 - (f.y + f.h / 2), W, H);
  camera.updateMatrixWorld();
}
function onScreen(p: Vec) {
  const v = new THREE.Vector3(...p).project(camera);
  return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
}

function portrait(c: Character) {
  const r = new Robot(c, { arms: false, legs: false }), s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 0.1, 20);
  s.background = new THREE.Color("#dcc9a3");
  s.environment = scene.environment;
  s.environmentIntensity = 0.36;
  const l = new THREE.DirectionalLight("#fff8ec", 2.45);
  l.position.set(-4.5, 10, 8.5);
  s.add(r.root, l, new THREE.HemisphereLight("#fff6e6", "#a77c52", 0.95));
  r.root.rotation.y = -0.28;
  cam.position.set(0, 1.95, 5.9);
  cam.lookAt(0, 1.82, 0);
  renderer.setPixelRatio(1);
  renderer.setSize(240, 240, false);
  renderer.render(s, cam);
  const out = canvas.toDataURL();
  renderer.setPixelRatio(devicePixelRatio);
  renderer.setSize(innerWidth, innerHeight, false);
  return out;
}

for (const w of FILE.witnesses) portraits[w.id] = portrait(witnessCharacter(looks[w.id]));
ui.innerHTML = markup();

const boxed = ui.querySelector(".box")?.getBoundingClientRect();
const beside = ui.querySelector(".beside")?.getBoundingClientRect();
const foot = ui.querySelector(".begin")?.getBoundingClientRect();
const folder0 = ui.querySelector(".folder");
const f: Rect = { x: 0, y: 0, w: innerWidth, h: boxed ? boxed.top : foot ? foot.top : innerHeight };
if (screen === "setup") { f.y = phone ? 50 : 40; f.h -= f.y + (phone ? 40 : 56); }
if (beside && !phone) { f.x = beside.right; f.w = innerWidth - beside.right; f.h = innerHeight; }
const right = ui.querySelector(".right")?.getBoundingClientRect();
if (right && !phone) f.w = right.left;
if (folder0 && phone) { f.y = 62; f.h -= 62; }
if (beside && phone) { f.y = 62; f.h = beside.top - 62; }
if (screen === "file" && dir === "courtroom" && phone) f.h = ui.querySelector(".sheet1")!.getBoundingClientRect().top;
if (screen === "verdict") {
  const p = ui.querySelector(".sheet1")!.getBoundingClientRect();
  if (phone) { f.y = 50; f.h = p.top - 50; } else { f.x = p.right; f.w = innerWidth - p.right; f.h = innerHeight; }
}
aim(view, f);

for (const el of ui.querySelectorAll<HTMLElement>(".plate")) {
  const p = onScreen(choices.find((c) => c.role === el.dataset.role)!.at);
  el.style.left = phone ? (el.dataset.role === "prosecutor" ? "26.3%" : "73.7%") : `${p.x}px`;
  el.style.top = `${boxed!.top - (phone ? 52 : 64)}px`;
}
for (const el of ui.querySelectorAll<HTMLElement>(".tagname")) {
  const i = Number(el.dataset.i), back = i % 2 === 1, xs = [-3.3, -1.65, 0, 1.65, 3.3];
  const p = onScreen([xs[i], back ? 4.05 : -0.12, back ? 3.0 : 5.6]);
  el.style.left = `${p.x}px`;
  el.style.top = `${p.y}px`;
  el.classList.toggle("above", back);
}
const folder = ui.querySelector<HTMLElement>(".folder");
if (folder) {
  const [w, h] = phone ? [1.62, 2.5] : [3.6, 2.42];
  const a = onScreen([-w / 2, DESK + 0.03, FOLDER_Z - h / 2]), b = onScreen([w / 2, DESK + 0.03, FOLDER_Z + h / 2]);
  Object.assign(folder.style, { left: `${a.x}px`, top: `${a.y}px`, width: `${b.x - a.x}px`, height: `${b.y - a.y}px` });
}
renderer.render(scene, camera);
Object.assign(window, { ready: true });

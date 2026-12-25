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
import { bake, box, mesh } from "../courtroom/bake";
import type { Vec } from "../courtroom/bake";
import { GOLD } from "../courtroom/wear";
import { DEFENDANT, DEFENSE, JUDGE, JURORS, PROSECUTOR, witnessCharacter } from "../courtroom/characters";
import type { Character, FaceName, Pose } from "../courtroom/characters";
import { Robot } from "../courtroom/robot";
import type { RobotOptions } from "../courtroom/robot";
import { JURY_BOX, buildRoom } from "../courtroom/room";
import { buildLooks } from "../game/looks";
import { DESK, FOLDER_Z, TOP, clouds, courthouse, office } from "./places";

const q = new URLSearchParams(location.search);
const dir = q.get("dir") ?? "courtroom", front = q.get("screen") === "setup" || q.get("screen") === "wait", screen = q.get("screen") ?? "home", role = q.get("role") ?? "defense";
const phone = innerWidth < 760; // one column
const side = !phone && innerHeight < 640; // wide but short: the unfolded iPhone Duo
const labels = innerWidth >= 1100; // room for a name by every witness
document.documentElement.className = `${phone ? "phone" : "wide"}${side ? " side" : ""}${innerHeight < 600 ? " short" : ""} dir-${dir} ${screen}`;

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
    ["Threatening email", "Sent to Grant from a hotel computer two days earlier. Grant's lawyer has the only copy.", "not in possession"],
    ["Bar receipt", "Two whiskeys charged to John Doe's room at 10:39 PM."],
  ],
  witnesses: [
    { id: "a", name: "Dolores Quigley", role: "Hotel bartender" },
    { id: "b", name: "Marcus Webb", role: "Night security guard" },
    { id: "c", name: "Dr. Elaine Porter", role: "Medical examiner" },
    { id: "d", name: "Rosa Delgado", role: "Hotel maid" },
    { id: "e", name: "Henry Grant", role: "The victim's brother" },
  ],
};
const n = Number(q.get("n") ?? 5); // to see the line-up with few or many witnesses
FILE.witnesses.push({ id: "f", name: "Gus Tanaka", role: "Taxi driver" }, { id: "g", name: "Ivy Marlow", role: "Hotel guest" });
FILE.witnesses.length = n;
const SUGGESTIONS = [
  "Murder", "Manslaughter", "Poisoning", "Arson", "Kidnapping", "Blackmail / Extortion",
  "Fraud / Embezzlement", "Theft / Heist", "Forgery / Counterfeiting", "Sabotage", "Hit and Run", "Assault",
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
  // Hats throw no shadow on faces here: a dark face would make one witness look guilty.
  r["head"].traverse((o) => { o.receiveShadow = false; });
  scene.add(r.root);
  return r;
}
// The things the lawyers have with them in court, carried by the handle or in the hand.
function carry(r: Robot, what: "folder" | "briefcase") {
  const g = new THREE.Group();
  if (what === "folder") {
    box(0.44, 0.58, 0.06, "#c9a25c", [0, -0.2, 0.06], g, 0.02);
    box(0.4, 0.54, 0.04, "#fbf8f0", [0.02, -0.17, 0.02], g, 0.01);
  } else {
    box(0.64, 0.42, 0.2, "#6e3f22", [0, -0.33, 0], g, 0.05);
    box(0.66, 0.04, 0.22, GOLD, [0, -0.25, 0], g, 0.01);
    mesh(new THREE.TorusGeometry(0.1, 0.022, 8, 20, Math.PI), "#3b2314", [0, -0.12, 0], g);
  }
  const b = bake(g);
  b.position.set(what === "folder" ? -0.69 : 0.69, 0.78, 0.12);
  r.root.add(b);
}
const holds = (i: number): Pose => {
  const p = looks[FILE.witnesses[i].id].prop;
  return ["none", "stethoscope", "lanyard"].includes(p) ? "hang" : "hold";
};

function courtroom(people: "all" | "jury" | "none", jury = true) {
  scene.background = new THREE.Color("#e9dcc0");
  scene.add(new THREE.HemisphereLight("#fff6e6", "#a77c52", 0.75), buildRoom(!front));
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
  if (jury) JURORS.forEach((c, i) => {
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
function indoors(open: [number, number] | null, table: number) {
  scene.background = new THREE.Color("#e9dcc0");
  scene.add(new THREE.HemisphereLight("#fff6e6", "#a77c52", 0.8), office(open, table));
  sun([-5, 9, 7.5], [0, 0, 0], 8);
  fill([6, 4, 6], 0.55);
}

interface View { from: Vec; at: Vec; fit: [number, number] }
let view: View;
// The folder is as wide as the screen lets it be.
const folderSize: [number, number] = phone ? [(2.6 * (innerWidth - 12)) / (innerHeight - 134), 2.5] : [3.6, 2.42];
// The witnesses in two rows, the second one up the steps, so nobody hides behind anybody.
const lineup = (i: number): Vec => {
  const x = (i - (FILE.witnesses.length - 1) / 2) * 1.75;
  return i % 2 ? [x, TOP, 1.6] : [x, 0, 5.4];
};
// The two lawyers, so a name can sit under each.
const choices: { role: string; name: string; at: Vec }[] = [];

function lawyers(p: Spot, d: Spot, namesAt: [Vec, Vec]) {
  if (screen === "wait") {
    p = { ...p, face: "think" };
    d = { ...d, face: "think" };
  }
  const mine = (r: string): Partial<Spot> => (screen === "setup" && role === r ? { face: "pleased" } : {});
  const a = put(PROSECUTOR, { scale: 1.06, ...p, ...mine("prosecutor") }), b = put(DEFENSE, { scale: 1.04, ...d, ...mine("defense") });
  if (p.pose === "hang") {
    carry(a, "folder");
    carry(b, "briefcase");
  }
  choices.push({ role: "prosecutor", name: "Prosecutor", at: namesAt[0] }, { role: "defense", name: "Defense Attorney", at: namesAt[1] });
}
const step = (r: string) => (screen === "setup" && role === r ? 0.55 : 0); // the picked one comes forward

if (screen === "verdict") {
  courtroom("jury");
  view = { from: [-1.85, 3.75, 1.5], at: [-4.95, 2.72, -2.2], fit: [4.7, 3.0] };
} else if (dir === "courtroom") {
  if (front) {
    courtroom("none", !phone);
    lawyers(
      { at: [-1.5, 0, 4.9 + step("prosecutor")], yaw: 0.16, pose: "hang" },
      { at: [1.5, 0, 4.9 + step("defense")], yaw: -0.16, pose: "hang" },
      [[-1.5, 0, 5.5], [1.5, 0, 5.5]],
    );
    view = { from: [0, 3.0, 12.2], at: [0, 1.62, 5.1], fit: phone || side ? [5.4, 4.3] : [7.4, 4.2] };
  } else {
    courtroom(screen === "file" ? "none" : "all", !phone);
    view = { from: [0, 6.1, 10.6], at: [0, 1.75, -1.3], fit: [14.6, 6.3] };
    if (screen === "home") view = phone || side ? { from: [0, 4.3, 9.4], at: [0, 2.75, -2.6], fit: [6.4, 5.2] } : { from: [0, 6.1, 11.4], at: [0, 3.1, -1.3], fit: [14.6, 8.6] };
    if (!phone && screen === "file") view = { from: [0, 2.9, 2.2], at: [0, 2.7, -3.2], fit: [side ? 2.9 : 3.7, 3.4] };
    if (phone && screen === "file") view = { from: [0, 4.3, 8.4], at: [0, 3.0, -2.6], fit: [5.4, 2.6] };
  }
} else if (dir === "steps") {
  outdoors();
  if (screen === "file") {
    FILE.witnesses.forEach((w, i) => {
      put(witnessCharacter(looks[w.id]), { at: lineup(i), yaw: -lineup(i)[0] * 0.05, pose: holds(i) });
    });
    const wide = 1.75 * (Math.max(5, FILE.witnesses.length) - 1) + 2.6;
    view = phone ? { from: [0, 5.2, 16], at: [0.15, 2.0, 4], fit: [wide + 1.1, 4.6] } : { from: [0, 5, 17], at: [0.15, 2.85, 3], fit: [wide + 2.6, 7.4] };
  } else {
    const x = front ? 1.45 : phone || side ? 1.7 : 3.1, z = front ? 6.4 : 5.4;
    lawyers(
      { at: [-x, 0, z + step("prosecutor")], yaw: 0.2, pose: "hang" },
      { at: [x, 0, z + step("defense")], yaw: -0.2, pose: "hang" },
      [[-x, 0, z + 0.6], [x, 0, z + 0.6]],
    );
    view = front
      ? { from: [0, 1.9, 14.5], at: [0, screen === "wait" && phone && innerHeight > 600 ? 0.95 : 1.65, 6], fit: phone || side ? [6.1, 4.4] : [7, 4.1] }
      : phone || side ? { from: [0, 2.2, 27], at: [0, 4.9, 0], fit: [12.6, 11.5] } : { from: [0, 2.2, 22], at: [0, 5.0, 0], fit: [20, 12.6] };
  }
} else {
  if (screen === "file") {
    indoors(folderSize, 6.4);
    view = { from: [0, DESK + 7, FOLDER_Z + 0.01], at: [0, DESK, FOLDER_Z], fit: phone ? [folderSize[0] + 0.04, 2.74] : [4.9, 2.72] };
  } else {
    const table = phone || side ? 2.5 : 3.6, x = table / 2 + 0.35;
    indoors(null, table);
    lawyers(
      { at: [-x, 0, 0.1], yaw: 0.95, pose: "desk" },
      { at: [x, 0, 0.1], yaw: -0.95, pose: "desk" },
      [[-x, 0, 0.1], [x, 0, 0.1]],
    );
    view = front
      ? { from: [0, 3.1, 8], at: [0, 1.65, 0], fit: phone || side ? [5.3, 4.1] : [7.4, 4] }
      : phone || side ? { from: [0, 3.3, 9.5], at: [0, 2.35, 0], fit: [5.6, 5.4] } : { from: [0, 3.3, 9.5], at: [0, 2.4, 0], fit: [11, 5.9] };
  }
}

// ---- The words and controls ----

const title = `<h1 class="title${dir === "steps" ? " sr-only" : ""}">Clanker Court</h1>`;
const list = (xs: string[]) => `<ul class="facts">${xs.map((x) => `<li>${x}</li>`).join("")}</ul>`;
const portraits: Record<string, string> = {};
const intro = `<header><div><span class="muted">Police case file</span><h2>${FILE.title}</h2><p>Charge against John Doe: <b>${FILE.charge}</b></p></div></header><p>${FILE.summary}</p>`;
const facts = `<h3>Established facts</h3>${list(FILE.facts)}`;
const questions = `<h3>Open questions</h3>${list(FILE.questions)}`;
const evidence = `<h3>Evidence</h3><dl>${FILE.evidence.map(([n, d, tag]) => `<div><dt>${n}${tag ? ` <span class="missing">${tag}</span>` : ""}</dt><dd>${d}</dd></div>`).join("")}</dl>`;
const people = () => `<h3>Witnesses available</h3><div class="people">${FILE.witnesses.map((w) => `<figure><img src="${portraits[w.id]}" alt=""><figcaption><b>${w.name}</b><span>${w.role}</span></figcaption></figure>`).join("")}</div>`;
const begin = `<div class="begin"><p>You are the <b>${role}</b>.</p><button class="primary">Begin Trial</button></div>`;

function markup() {
  const hud = `<div class="hud">${screen === "file" ? "<button>Main Menu</button>" : ""}<button class="settings-button">Settings</button></div>`;
  if (screen === "home") return `${hud}${title}
    <section class="box menu">
      <p>You're the attorney. The witnesses, judge, and jury are all AI. Generate a case and take it to trial.</p>
      <div class="ctl ctl-pair"><button class="primary">Solo, Against AI</button><button>Host a Multiplayer Game</button></div>
    </section>
    <footer class="by">Made by <a href="/">Mike Delmonaco</a></footer>`;
  if (screen === "setup") return `${hud}
    ${choices.map((c) => `<button class="plate${c.role === role ? " on" : ""}" data-role="${c.role}"><i></i>${c.name}</button>`).join("")}
    <section class="box form">
      <p class="hint">${role === "prosecutor" ? "You open first, call your witnesses first, and bear the burden of proof." : "You open second and present your case after the prosecution rests."}</p>
      <label>Case idea (optional)</label>
      <input type="text" placeholder="${phone || side ? "Leave blank for a surprise" : "Leave blank for a surprise, or describe what you want..."}">
      <div class="ideas">${SUGGESTIONS.map((s) => `<button class="small">${s}</button>`).join("")}</div>
      <div class="ctl"><button>Back</button><button class="primary">Generate Case</button></div>
    </section>`;
  if (screen === "wait") return `${hud}
    <section class="box form wait"><h2>Preparing Your Case</h2><ol>
      <li class="done">Write the story</li><li class="done">Prepare the witnesses</li>
      <li class="now"><i class="spinner"></i>Put together the case file</li><li>Seat the judge and jury</li></ol></section>`;
  if (screen === "verdict") return `${hud}
    <section class="paper sheet1 outcome"><header><span class="muted">${FILE.title}</span><h2>Not Guilty</h2><h3>You won the case.</h3></header>
    <p>You were the <b>defense</b>. The jury got it right: John Doe is innocent.</p>
    <p>The jury could not get past the eleven missing minutes on the hallway camera, and nobody could put the vial in John Doe's hands.</p>
    <h3>What really happened</h3><p>Henry Grant poisoned his brother's whiskey at the bar before John Doe carried it upstairs, then washed the glasses while the camera was off.</p>
    <h3>Timeline</h3>${list(["10:31 PM. Henry Grant visits the bar while Dolores Quigley is in the back.", "10:47 PM. John Doe brings both drinks to room 412.", "11:20 PM. Henry Grant turns off the hallway camera from the office."])}
    ${evidence}</section>
    <div class="begin"><button>Transcript</button><button>Case File</button><button class="primary">New Case</button></div>`;
  if (dir === "office") return `${hud}<section class="folder">${phone
    ? `<div class="paper">${intro}${people()}${facts}${questions}${evidence}</div>`
    : `<div class="paper">${intro}${facts}${questions}</div><div class="paper">${people()}${evidence}</div>`}</section>${begin}`;
  if (dir === "steps") return `${hud}<section class="paper beside">${intro}${labels ? "" : people()}${facts}${questions}${evidence}</section>
    ${!labels ? "" : FILE.witnesses.map((w, i) => `<div class="tagname" data-i="${i}"><b>${w.name}</b><span>${w.role}</span></div>`).join("")}${begin}`;
  return `${hud}<section class="paper sheet1 right">${intro}${people()}<div class="cols"><div>${facts}${questions}</div><div>${evidence}</div></div></section>${begin}`;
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
// On a phone the paper scrolls up over the scene, and the corner buttons go with it.
const page = phone && ui.querySelector(".paper:not(.folder .paper)");
if (page) {
  const roll = document.createElement("div");
  roll.className = "roll";
  ui.prepend(roll);
  roll.append(ui.querySelector(".hud")!, page);
  roll.scrollTop = Number(q.get("scroll") ?? 0);
}

const boxed = ui.querySelector(".box")?.getBoundingClientRect();
const beside = ui.querySelector(".beside")?.getBoundingClientRect();
const foot = ui.querySelector(".begin")?.getBoundingClientRect();
const folder0 = ui.querySelector(".folder");
const f: Rect = { x: 0, y: 0, w: innerWidth, h: boxed ? boxed.top : foot ? foot.top : innerHeight };
if (side && boxed) { f.w = boxed.left; f.h = innerHeight; }
if (screen === "wait" && !side) { f.y = 60; f.h -= 76; }
if (screen === "setup") { f.y = phone ? 50 : 40; f.h -= f.y + (phone || side ? 66 : 92); }
if (beside && !phone) { f.x = beside.right; f.w = innerWidth - beside.right; f.h = innerHeight; }
const right = ui.querySelector(".right")?.getBoundingClientRect();
if (right && !phone) f.w = right.left;
if (folder0 && phone) { f.y = 62; f.h -= 62; }
if (beside && phone) { f.y = 62; f.h = 262 - 62; }
if (screen === "file" && dir === "courtroom" && phone) f.h = 190;
if (screen === "verdict") {
  const p = ui.querySelector(".sheet1")!.getBoundingClientRect();
  if (phone) { f.y = 50; f.h = 200; } else { f.x = p.right; f.w = innerWidth - p.right; f.h = innerHeight; }
}
aim(view, f);

for (const el of ui.querySelectorAll<HTMLElement>(".plate")) {
  const p = onScreen(choices.find((c) => c.role === el.dataset.role)!.at);
  const half = el.dataset.role === "prosecutor" ? 0.263 : 0.737;
  el.style.left = `${phone ? innerWidth * half : side ? boxed!.left * half : p.x}px`;
  el.style.top = `${side ? innerHeight - 58 : boxed!.top - (phone ? 52 : 64)}px`;
}
for (const el of ui.querySelectorAll<HTMLElement>(".tagname")) {
  const i = Number(el.dataset.i), back = i % 2 === 1, [x, y, z] = lineup(i);
  const p = onScreen([x, back ? y + 3.4 : y - 0.12, z + (back ? 0 : 0.4)]);
  el.style.left = `${p.x}px`;
  el.style.top = `${p.y}px`;
  el.classList.toggle("above", back);
}
const folder = ui.querySelector<HTMLElement>(".folder");
if (folder) {
  const [w, h] = folderSize;
  const a = onScreen([-w / 2, DESK + 0.03, FOLDER_Z - h / 2]), b = onScreen([w / 2, DESK + 0.03, FOLDER_Z + h / 2]);
  Object.assign(folder.style, { left: `${a.x}px`, top: `${a.y}px`, width: `${b.x - a.x}px`, height: `${b.y - a.y}px` });
}
renderer.render(scene, camera);
Object.assign(window, { ready: true });

import * as THREE from "three";
import { V, bake, ball, box, cyl, link, mesh, paint, tube, twoSided } from "./bake";
import type { Vec } from "./bake";
import { GOLD } from "./wear";

const W1 = "#9b6c48"; // wood
const W2 = "#7c5237"; // wood, darker
const W3 = "#bd8f66"; // wood, lighter trim
const CREAM = "#efe7d6";
const INK = "#2b2b33";

// Where the jury box stands. The jurors sit inside it, in its coordinates.
export const JURY_BOX = { position: [-5.05, 0.75, -2.0] as Vec, yaw: 0.42 };

function group(parent: THREE.Object3D, at: Vec, yaw = 0) {
  const g = new THREE.Group();
  g.position.set(...at);
  g.rotation.y = yaw;
  parent.add(g);
  return g;
}

function panels(w: number, h: number, parent: THREE.Object3D, n: number) {
  box(w, h, 0.12, W1, [0, h / 2, 0], parent, 0.01, 1);
  const pw = w / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + pw * (i + 0.5);
    box(pw - 0.24, h - 0.42, 0.05, W2, [x, h / 2, 0.06], parent, 0.01, 1);
    box(pw - 0.38, h - 0.56, 0.07, W1, [x, h / 2, 0.075], parent, 0.03);
  }
  box(w + 0.04, 0.1, 0.24, W3, [0, h + 0.03, 0.03], parent, 0.03);
  box(w + 0.02, 0.14, 0.18, W2, [0, 0.07, 0.03], parent, 0.02);
}

export function doors(R: THREE.Object3D, at: Vec, yaw: number) {
  const g = group(R, at, yaw);
  box(2.7, 4.3, 0.2, W3, [0, 2.15, 0.05], g, 0.04);
  for (const s of [-1, 1]) {
    box(1.12, 3.95, 0.14, W2, [s * 0.58, 1.98, 0.13], g, 0.02);
    for (const y of [2.95, 1.05]) box(0.8, 1.5, 0.06, W1, [s * 0.58, y, 0.2], g, 0.04);
    ball(0.08, GOLD, [s * 0.14, 1.95, 0.29], g);
  }
}

function floor(R: THREE.Object3D) {
  const boards = ["#d8c3a5", "#d1ba9b", "#ddcab0", "#cdb595", "#d5bfa0"];
  const flat = (w: number, d: number, color: string, at: Vec) => {
    mesh(new THREE.PlaneGeometry(w, d), color, at, R).rotation.x = -Math.PI / 2;
  };
  flat(20, 16, "#a98f70", [0, -0.01, 3]);
  let k = 0;
  for (let x = -9; x < 9; x += 0.42, k++) {
    for (let z = -5 - ((k * 1.7) % 2.4); z < 9; z += 2.6) {
      flat(0.405, 2.585, boards[(k * 3 + Math.floor((z + 9) * 7)) % 5], [x, 0, z + 1.3]);
    }
  }
}

function walls(R: THREE.Object3D) {
  const wall = (w: number, at: Vec, yaw: number) => {
    const g = group(R, at, yaw);
    box(w, 5.6, 0.1, CREAM, [0, 2.8, -0.05], g, 0.01, 1);
    panels(w, 1.7, g, Math.round(w / 1.5));
    box(w, 0.22, 0.2, W3, [0, 5.3, 0.05], g, 0.03, 1);
  };
  wall(17, [0, 0, -4.6], 0);
  wall(13, [-8, 0, 1.6], Math.PI / 2);
  wall(13, [8, 0, 1.6], -Math.PI / 2);
  doors(R, [-7.9, 0, 0.9], Math.PI / 2);
  doors(R, [7.9, 0, 0.9], -Math.PI / 2);

  // The wall behind the audience. It's made of flat sheets facing into the room, so the wide
  // camera, which stands outside, looks straight through it.
  const back = group(R, [0, 0, 8.1], Math.PI);
  const sheet = (w: number, h: number, x: number, y: number, z: number, color: string) =>
    mesh(new THREE.PlaneGeometry(w, h), color, [x, y, z], back);
  sheet(16.2, 5.6, 0, 2.8, 0, CREAM);
  sheet(16.2, 1.7, 0, 0.85, 0.02, W1);
  for (let i = 0; i < 11; i++) {
    sheet(1.2, 1.28, -7.3 + i * 1.46, 0.85, 0.03, W2);
    sheet(1.08, 1.16, -7.3 + i * 1.46, 0.85, 0.04, W1);
  }
  sheet(16.2, 0.12, 0, 1.76, 0.05, W3);
  sheet(16.2, 0.22, 0, 5.3, 0.05, W3);
  sheet(3.0, 4.3, 0, 2.15, 0.06, W3);
  for (const s of [-1, 1]) {
    sheet(1.2, 3.95, s * 0.62, 1.98, 0.07, W2);
    for (const y of [2.95, 1.05]) sheet(0.84, 1.5, s * 0.62, y, 0.08, W1);
  }
}

function bench(R: THREE.Object3D) {
  // A lighter panel behind the judge, so the black robe stands out.
  const p = group(R, [0, 0, -4.42]);
  box(4.9, 4.7, 0.16, "#d3b48e", [0, 2.35, 0], p, 0.02, 1);
  for (const s of [-1, 1]) {
    box(0.42, 4.9, 0.32, W1, [s * 2.6, 2.45, 0.06], p, 0.04);
    box(0.56, 0.2, 0.42, W3, [s * 2.6, 4.95, 0.08], p, 0.04);
  }
  box(6, 0.26, 0.46, W3, [0, 5.12, 0.08], p, 0.05);
  for (const s of [-1, 0, 1]) box(1.36, 3.9, 0.06, "#dfc4a0", [s * 1.52, 2.35, 0.09], p, 0.03);

  const b = group(R, [0, 0, -2.9]);
  box(5.2, 0.36, 3, W2, [0, 0.18, -0.1], b, 0.03);
  const f = group(b, [0, 0.36, 0.55]);
  panels(4.2, 1.62, f, 3);
  box(4.6, 0.14, 0.85, W3, [0, 1.72, -0.18], f, 0.05);
  for (const s of [-1, 1]) box(0.12, 1.62, 1.3, W1, [s * 2.1, 0.81, -0.6], f, 0.02);
  cyl(0.2, 0.22, 0.07, W2, [0.88, 1.83, 0.05], f);
  box(0.62, 0.05, 0.44, "#fbf8f0", [-1.1, 1.815, -0.12], f, 0.01);
}

function witnessStand(R: THREE.Object3D) {
  const w = group(R, [3.45, 0, -2.1]);
  box(2, 0.3, 1.9, W2, [0, 0.15, -0.1], w, 0.03);
  panels(1.7, 0.92, group(w, [0, 0.3, 0.72]), 2);
  panels(1.4, 0.92, group(w, [-0.85, 0.3, 0], -Math.PI / 2), 1);
  panels(1.4, 0.92, group(w, [0.85, 0.3, 0], Math.PI / 2), 1);
  tube([[-0.66, 1.28, 0.74], [-0.64, 1.5, 0.76], [-0.46, 1.6, 0.82]], 0.022, INK, w);
  ball(0.075, INK, [-0.42, 1.61, 0.84], w, [1.3, 1, 1]);
  cyl(0.09, 0.1, 0.04, INK, [-0.66, 1.29, 0.74], w);
}

function juryBox(R: THREE.Object3D) {
  const j = group(R, JURY_BOX.position, JURY_BOX.yaw);
  box(4.5, 0.78, 2.5, W2, [0, -0.37, -0.6], j, 0.03);
  box(4.3, 0.2, 1.1, W2, [0, 0.1, -0.1], j, 0.02);
  box(4.3, 0.62, 1.1, W2, [0, 0.31, -1.15], j, 0.02);
  panels(4.4, 1.12, group(j, [0, 0, 0.5]), 4);
  for (const s of [-1, 1]) panels(2.2, 1.12, group(j, [s * 2.16, 0, -0.65], (s * Math.PI) / 2), 2);
}

function tables(R: THREE.Object3D) {
  for (const s of [-1, 1]) {
    const t = group(R, [s * 3.45, 0, s < 0 ? 2.6 : 1.65], -s * 0.95);
    box(2.7, 0.11, 1.05, W3, [0, 1.12, 0], t, 0.04);
    box(2.4, 0.75, 0.06, W1, [0, 0.72, 0.42], t, 0.02);
    for (const a of [-1, 1]) for (const c of [-1, 1]) box(0.12, 1.08, 0.12, W2, [a * 1.22, 0.54, c * 0.42], t, 0.02, 1);
    box(0.5, 0.03, 0.66, "#fbf8f0", [s > 0 ? 0.35 : -0.55, 1.19, 0.05], t, 0.008, 1);
    if (s < 0) box(0.5, 0.09, 0.66, "#c9a25c", [-0.7, 1.22, 0], t, 0.01);
  }
  const chair = group(R, [5.42, 0, 2.32], -0.95); // the defendant's
  box(0.95, 0.1, 0.7, W2, [0, 0.24, 0.1], chair);
  box(1.0, 0.62, 0.09, W2, [0, 1.12, -0.3], chair, 0.04);
  box(0.8, 0.42, 0.1, W1, [0, 1.12, -0.28], chair, 0.03);
  for (const a of [-1, 1]) for (const b of [-0.28, 0.38]) {
    box(0.08, b < 0 ? 1.1 : 0.24, 0.08, W2, [a * 0.42, b < 0 ? 0.55 : 0.12, b], chair, 0.03, 1);
  }
}

// The defense's. It's its own object because it's in the way when the camera looks at the witness stand.
function briefcase(R: THREE.Object3D) {
  const q = group(group(R, [3.45, 0, 1.65], -0.95), [-0.95, 1.18, 0.1], 0.2);
  q.scale.setScalar(0.8);
  box(0.8, 0.52, 0.24, "#6e3f22", [0, 0.27, 0], q, 0.06);
  box(0.82, 0.05, 0.26, GOLD, [0, 0.36, 0], q, 0.01);
  mesh(new THREE.TorusGeometry(0.12, 0.025, 8, 20, Math.PI), "#3b2314", [0, 0.53, 0], q);
}

// The scales from the game's logo, as a real brass scale on the clerk's desk.
function clerksDesk(R: THREE.Object3D) {
  const c = group(R, [0, 0, -0.95]);
  box(2, 0.1, 0.8, W3, [0, 0.98, 0], c, 0.03);
  box(1.8, 0.93, 0.66, W2, [0, 0.47, 0], c, 0.02);
  box(1.6, 0.7, 0.06, W1, [0, 0.48, 0.32], c, 0.03);
  cyl(0.2, 0.24, 0.06, GOLD, [0, 1.06, 0], c);
  cyl(0.025, 0.035, 0.72, GOLD, [0, 1.42, 0], c);
  ball(0.05, GOLD, [0, 1.8, 0], c);
  link(V(-0.42, 1.7, 0), V(0.42, 1.7, 0), 0.02, GOLD, c);
  for (const s of [-1, 1]) {
    for (const a of [-1, 1]) link(V(s * 0.42, 1.7, 0), V(s * 0.42 + a * 0.15, 1.36, 0), 0.007, GOLD, c, 6);
    mesh(new THREE.SphereGeometry(0.18, 24, 10, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38), twoSided(GOLD), [s * 0.42, 1.43, 0], c);
  }
}

function flag(R: THREE.Object3D) {
  const f = group(R, [-2.75, 0, -3.9]);
  cyl(0.03, 0.03, 4, GOLD, [0, 2, 0], f);
  ball(0.08, GOLD, [0, 4.05, 0], f);
  cyl(0.22, 0.26, 0.1, GOLD, [0, 0.05, 0], f);
  // u runs out from the pole, v runs up. The cloth sags and folds, and the stripes follow it.
  const W = 0.95 * 0.62, H = 1.9;
  const cloth = (u: number, v: number, off: number): Vec => [
    0.04 + u * W,
    3.85 - (1 - v) * H - u * 0.55 * (0.6 + 0.4 * v),
    Math.sin(u * 11) * 0.1 * (0.4 + 0.6 * (1 - v)) + off,
  ];
  const strip = (u1: number, v0: number, v1: number, color: string, off = 0) => {
    const g = new THREE.PlaneGeometry(1, 1, 36, 2), a = g.attributes.position;
    for (let i = 0; i < a.count; i++) a.setXYZ(i, ...cloth((a.getX(i) + 0.5) * u1, v0 + (a.getY(i) + 0.5) * (v1 - v0), off));
    g.computeVertexNormals();
    mesh(g, twoSided(paint(color, 0.85)), [0, 0, 0], f);
  };
  for (let i = 0; i < 13; i++) strip(1, i / 13, (i + 1) / 13, i % 2 ? "#f6f1e6" : "#b5353c");
  strip(0.42, 6 / 13, 1, "#2d4a80", 0.008);
  for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) {
    ball(0.016, "#ffffff", cloth(0.05 + c * 0.1, 0.52 + r * 0.095, 0.015), f, [1, 1, 0.3], 8);
  }
}

function rail(R: THREE.Object3D) {
  for (const s of [-1, 1]) {
    const y = group(R, [s * 4.7, 0, 4.1]);
    box(6, 0.12, 0.2, W3, [0, 1, 0], y, 0.05);
    box(6, 0.12, 0.16, W2, [0, 0.1, 0], y, 0.02);
    for (let i = 0; i < 15; i++) cyl(0.045, 0.045, 0.86, W1, [-2.8 + i * 0.4, 0.55, 0], y, 10);
  }
}

export function buildRoom(): THREE.Group {
  const shell = new THREE.Group(), furniture = new THREE.Group(), bag = new THREE.Group();
  for (const part of [floor, walls]) part(shell);
  for (const part of [bench, witnessStand, juryBox, tables, clerksDesk, flag, rail]) part(furniture);
  const room = new THREE.Group();
  briefcase(bag);
  const baked = bake(bag);
  baked.name = "briefcase";
  room.add(bake(shell), bake(furniture), baked);
  // The light comes in over the walls, so they don't throw shadows across the room.
  room.children[0].traverse((o) => { o.castShadow = false; });
  return room;
}

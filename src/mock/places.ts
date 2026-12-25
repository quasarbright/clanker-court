import * as THREE from "three";
import { V, bake, ball, box, cyl, link, mesh, paint, polygon, slab, twoSided } from "../courtroom/bake";
import type { Vec } from "../courtroom/bake";
import { GOLD } from "../courtroom/wear";

// The two places the pre-trial mocks add next to the courtroom: a law office and the courthouse steps.

const W1 = "#9b6c48", W2 = "#7c5237", W3 = "#bd8f66", CREAM = "#efe7d6";
const STONE = "#e6dcc8", STONE2 = "#d3c6ad", STONE3 = "#f1e9d9";

function group(parent: THREE.Object3D, at: Vec, yaw = 0) {
  const g = new THREE.Group();
  g.position.set(...at);
  g.rotation.y = yaw;
  parent.add(g);
  return g;
}

export function scales(parent: THREE.Object3D, at: Vec, size = 1) {
  const c = group(parent, at);
  c.scale.setScalar(size);
  cyl(0.2, 0.24, 0.06, GOLD, [0, 0.03, 0], c);
  cyl(0.025, 0.035, 0.72, GOLD, [0, 0.39, 0], c);
  ball(0.05, GOLD, [0, 0.77, 0], c);
  link(V(-0.42, 0.67, 0), V(0.42, 0.67, 0), 0.02, GOLD, c);
  for (const s of [-1, 1]) {
    for (const a of [-1, 1]) link(V(s * 0.42, 0.67, 0), V(s * 0.42 + a * 0.15, 0.33, 0), 0.007, GOLD, c, 6);
    mesh(new THREE.SphereGeometry(0.18, 24, 10, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38), twoSided(GOLD), [s * 0.42, 0.4, 0], c);
  }
  return c;
}

// Words cut into something flat, drawn at a size that stays crisp close up.
export function lettering(text: string, w: number, h: number, color: string, at: Vec, light?: string) {
  const c = document.createElement("canvas");
  c.width = 4096;
  c.height = Math.round((4096 * h) / w);
  const x = c.getContext("2d")!;
  x.textAlign = "center";
  x.textBaseline = "middle";
  let size = c.height * 0.86;
  x.letterSpacing = `${size * 0.06}px`;
  x.font = `700 ${size}px "Zilla Slab"`;
  size *= Math.min(1, (c.width * 0.96) / x.measureText(text).width);
  x.letterSpacing = `${size * 0.06}px`;
  x.font = `700 ${size}px "Zilla Slab"`;
  if (light) {
    x.fillStyle = light;
    x.fillText(text, c.width / 2, c.height / 2 + size * 0.03);
  }
  x.fillStyle = color;
  x.fillText(text, c.width / 2, c.height / 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.8 }));
  m.position.set(...at);
  m.receiveShadow = true;
  return m;
}

// ---- The courthouse ----

export const TOP = 1.2; // how high the steps climb

export function courthouse(): THREE.Group {
  const R = new THREE.Group(), out = new THREE.Group();
  const flat = (w: number, d: number, color: string, at: Vec) => {
    mesh(new THREE.PlaneGeometry(w, d), color, at, R).rotation.x = -Math.PI / 2;
  };
  flat(120, 80, "#8fb06c", [0, -0.03, 0]);
  flat(15, 40, "#cfc3ac", [0, -0.015, 20]);
  for (let i = -3; i < 3; i++) for (let k = 0; k < 9; k++) flat(2.4, 2.4, (i + k) % 2 ? "#ddd2bc" : "#d6cab2", [i * 2.45 + 1.22, 0, 5.4 + k * 2.45]);

  // Steps, with a low wall and a lamp at each end
  for (let i = 0; i < 6; i++) box(13, 0.2, 6 - i * 0.42 + 1, i % 2 ? STONE2 : STONE, [0, 0.1 + i * 0.2, 1.1 - i * 0.21], R, 0.02, 1);
  for (const s of [-1, 1]) {
    box(1.5, 1.35, 4.2, STONE, [s * 7.2, 0.67, 2.6], R, 0.04);
    box(1.7, 0.16, 4.4, STONE3, [s * 7.2, 1.4, 2.6], R, 0.04);
    cyl(0.2, 0.26, 0.2, "#2f3a36", [s * 7.2, 1.58, 3.9], R);
    cyl(0.06, 0.09, 2.1, "#2f3a36", [s * 7.2, 2.6, 3.9], R);
    ball(0.36, paint("#fff3d2", 0.4, 0, 0.35), [s * 7.2, 3.95, 3.9], R);
    cyl(0.1, 0.18, 0.1, "#2f3a36", [s * 7.2, 3.62, 3.9], R);
  }

  // Walls, doors, windows
  const z = -3;
  box(18, 7.2, 0.6, "#e9dfca", [0, TOP + 3.4, z - 0.3], R, 0.02, 1);
  box(18.2, 0.9, 0.8, STONE2, [0, TOP + 0.2, z - 0.3], R, 0.03, 1);
  for (const s of [-1, 1]) box(4, 1.4, 5.4, STONE2, [s * 9.2, 0.6, z + 1.2], R, 0.03, 1);
  box(3.3, 4.9, 0.3, STONE3, [0, TOP + 2.45, z + 0.05], R, 0.03);
  for (const s of [-1, 1]) {
    box(1.28, 4.4, 0.16, W2, [s * 0.67, TOP + 2.2, z + 0.2], R, 0.02);
    for (const y of [3.35, 1.95, 0.75]) box(0.94, y > 3 ? 1.3 : y > 1 ? 1.1 : 0.9, 0.08, W1, [s * 0.67, TOP + y, z + 0.28], R, 0.04);
    link(V(s * 0.16, TOP + 1.6, z + 0.4), V(s * 0.16, TOP + 2.3, z + 0.4), 0.045, GOLD, R);
    for (const x of [3.4, 6.0]) {
      box(1.5, 3.5, 0.2, STONE3, [s * x, TOP + 2.7, z + 0.05], R, 0.03);
      box(1.14, 3.1, 0.1, "#6f95a8", [s * x, TOP + 2.7, z + 0.13], R, 0.01);
      box(0.08, 3.1, 0.1, STONE3, [s * x, TOP + 2.7, z + 0.18], R, 0.01, 1);
      for (const y of [1.7, 2.7, 3.7]) box(1.14, 0.08, 0.1, STONE3, [s * x, TOP + y, z + 0.18], R, 0.01, 1);
    }
  }

  // Columns
  for (const x of [-6.1, -3.9, -1.95, 1.95, 3.9, 6.1]) {
    box(1.1, 0.24, 1.1, STONE3, [x, TOP + 0.12, -0.7], R, 0.03);
    cyl(0.46, 0.5, 0.2, STONE3, [x, TOP + 0.33, -0.7], R, 32);
    cyl(0.35, 0.42, 5, "#f3ebdc", [x, TOP + 2.9, -0.7], R, 32);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      link(V(x + Math.cos(a) * 0.4, TOP + 0.55, -0.7 + Math.sin(a) * 0.4), V(x + Math.cos(a) * 0.335, TOP + 5.2, -0.7 + Math.sin(a) * 0.335), 0.045, "#e4d9c4", R, 8);
    }
    cyl(0.52, 0.36, 0.24, STONE3, [x, TOP + 5.5, -0.7], R, 32);
    box(1.1, 0.2, 1.1, STONE3, [x, TOP + 5.7, -0.7], R, 0.03);
  }

  // The beam with the name on it, and the gable
  box(14.6, 1.35, 3.4, STONE, [0, TOP + 6.47, -1.7], R, 0.03, 1);
  box(15.2, 0.24, 3.8, STONE3, [0, TOP + 7.25, -1.7], R, 0.04, 1);
  slab(polygon([[-7.5, 0], [7.5, 0], [0, 2.5]]), 3, STONE, [0, TOP + 7.37, -3.2], R, 0.02);
  for (const s of [-1, 1]) {
    const L = Math.hypot(7.7, 2.62);
    const b = box(L, 0.3, 3.6, STONE3, [s * 3.8, TOP + 7.37 + 1.38, -1.65], R, 0.04, 1);
    b.rotation.z = -s * Math.atan2(2.62, 7.7);
  }
  scales(R, [0, TOP + 7.5, 0], 1.75);

  // Trees and hedges on both sides
  for (const s of [-1, 1]) {
    box(6, 1.1, 1.2, "#6c9152", [s * 12.6, 0.5, 2.6], R, 0.3, 4);
    for (const [x, zz, k] of [[11.5, -2, 1.1], [15.5, 0.5, 1.3], [19.5, -4, 1.6]]) {
      cyl(0.2 * k, 0.28 * k, 2.6 * k, W2, [s * x, 1.3 * k, zz], R);
      ball(1.6 * k, "#7ba35c", [s * x, 3.6 * k, zz], R, [1, 0.92, 1]);
      ball(1.1 * k, "#86ae66", [s * x - 0.9 * k, 3.1 * k, zz + 0.5], R);
      ball(1.05 * k, "#729a54", [s * x + 0.9 * k, 3.3 * k, zz + 0.2], R);
    }
  }
  out.add(bake(R));
  out.add(lettering("CLANKER COURT", 11, 0.98, "#5c4a35", [0, TOP + 6.47, 0.015], "#fffaf0"));
  return out;
}

export function clouds(): THREE.Group {
  const g = new THREE.Group(), white = paint("#ffffff", 1, 0, 0.55);
  for (const [x, y, k] of [[-15, 13, 1.5], [14, 11, 1.8], [-24, 7, 1.7], [26, 16, 2]]) {
    for (const [dx, dy, r] of [[-1.6, 0, 0.9], [-0.5, 0.45, 1.25], [0.9, 0.2, 1.05], [2, -0.1, 0.7]]) ball(r * k, white, [x + dx * k, y + dy * k, -26], g, [1, 0.8, 0.5]);
  }
  const b = bake(g);
  b.traverse((o) => { o.castShadow = false; });
  return b;
}

// ---- The law office ----

export const DESK = 1.12;
export const FOLDER_Z = 0.75;

export function office(open: [w: number, h: number] | null): THREE.Group {
  const R = new THREE.Group(), F = new THREE.Group();
  const boards = ["#b98d63", "#b2855b", "#c0956c", "#ad8158"];
  for (let k = 0, x = -9; x < 9; x += 0.5, k++) box(0.485, 0.04, 18, boards[(k * 3) % 4], [x, -0.02, 2], R, 0.004, 1);
  box(8, 0.03, 5.6, "#7f2f35", [0, 0.015, 0.6], R, 0.01, 1);
  box(7.5, 0.034, 5.1, "#d9b873", [0, 0.016, 0.6], R, 0.01, 1);
  box(7.3, 0.038, 4.9, "#8d383e", [0, 0.017, 0.6], R, 0.01, 1);

  const z = -2.6;
  box(18, 6, 0.1, CREAM, [0, 3, z - 0.05], R, 0.01, 1);
  box(18, 1.5, 0.1, W1, [0, 0.75, z + 0.02], R, 0.01, 1);
  for (let i = 0; i < 12; i++) {
    box(1.24, 1.05, 0.08, W2, [-8.2 + i * 1.5, 0.78, z + 0.06], R, 0.02);
    box(1.1, 0.92, 0.1, W1, [-8.2 + i * 1.5, 0.78, z + 0.075], R, 0.03);
  }
  box(18, 0.12, 0.22, W3, [0, 1.54, z + 0.06], R, 0.03);

  // Shelves of law books, in sets
  const sets = ["#7f2f35", "#2d4a66", "#4a6a4c", "#a5732f", "#5b3f2e"];
  for (const s of [-1, 1]) {
    const b = group(R, [s * 4.55, 0, z + 0.3]);
    box(3.1, 5.1, 0.1, W2, [0, 2.55, -0.2], b, 0.01, 1);
    for (const a of [-1, 1]) box(0.14, 5.1, 0.6, W1, [a * 1.55, 2.55, 0], b, 0.02);
    for (let r = 0; r < 6; r++) box(3.1, 0.12, 0.6, r === 5 ? W3 : W1, [0, 0.08 + r * 1.0, 0], b, 0.02);
    for (let r = 0; r < 5; r++) {
      let x = -1.42;
      const color = sets[(r * 2 + (s > 0 ? 3 : 0)) % 5], color2 = sets[(r * 2 + (s > 0 ? 4 : 1)) % 5];
      for (let i = 0; x < 1.3; i++) {
        if (r === 3 && s < 0 && x > 0.35) break;
        const w = 0.17, h = 0.72;
        const c = i < 8 ? color : color2;
        box(w - 0.012, h, 0.4, c, [x + w / 2, 0.14 + r + h / 2, 0.04], b, 0.02);
        for (const y of [0.2, 0.56]) box(w - 0.008, 0.035, 0.404, "#d9b873", [x + w / 2, 0.14 + r + y, 0.04], b, 0.004, 1);
        x += w;
      }
      if (r === 3 && s < 0) scales(b, [0.92, 3.14, 0.05], 0.85);
    }
  }

  // Window onto the day outside
  box(4.6, 3.3, 0.16, W3, [0, 3.45, z + 0.02], R, 0.03);
  box(4.2, 2.9, 0.1, paint("#bfdcea", 1, 0, 0.6), [0, 3.45, z + 0.08], R, 0.01, 1);
  for (const [x, y, r] of [[-1.2, 4.2, 0.24], [-0.85, 4.3, 0.33], [-0.45, 4.2, 0.25], [1.2, 3.8, 0.2], [1.5, 3.85, 0.25]]) ball(r, paint("#ffffff", 1, 0, 0.6), [x, y, z + 0.13], R, [1.2, 0.8, 0.05]);
  for (const [x, w, h] of [[-1.7, 0.7, 0.9], [-0.95, 0.6, 0.6], [1.0, 0.7, 0.75], [1.72, 0.6, 1.1]]) box(w, h, 0.03, paint("#93b0bd", 1, 0, 0.4), [x, 2.0 + h / 2, z + 0.14], R, 0.005, 1);
  for (const x of [-0.72, 0.72]) box(0.09, 2.9, 0.12, W3, [x, 3.45, z + 0.14], R, 0.01);
  box(4.2, 0.09, 0.12, W3, [0, 3.75, z + 0.14], R, 0.01);
  box(4.9, 0.14, 0.4, W3, [0, 1.78, z + 0.15], R, 0.03);

  // The desk
  const t = group(R, [0, 0, 0.75]);
  box(6.2, 0.13, 3.1, W3, [0, DESK - 0.065, 0], t, 0.05);
  box(5.7, 0.95, 2.6, W1, [0, 0.52, 0], t, 0.02);
  for (let i = 0; i < 4; i++) {
    box(1.24, 0.72, 0.08, W2, [-2.1 + i * 1.4, 0.54, 1.3], t, 0.02);
    box(1.08, 0.58, 0.1, W1, [-2.1 + i * 1.4, 0.54, 1.31], t, 0.03);
  }

  // Banker's lamp
  const l = group(R, [-2.55, DESK, 0.1], 0.35);
  cyl(0.24, 0.28, 0.07, GOLD, [0, 0.035, 0], l);
  cyl(0.03, 0.03, 0.72, GOLD, [0, 0.4, 0], l);
  const shade = mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.95, 24, 1, false, 0, Math.PI), twoSided(paint("#2f7d55", 0.25)), [0, 0.74, 0.02], l);
  shade.rotation.set(0, 0, Math.PI / 2);

  // Papers, coffee, a briefcase
  const pile = group(R, [2.45, DESK, 0.05], -0.12);
  ["#c9a25c", "#b5895a", "#d9b873", "#c9a25c"].forEach((c, i) => box(0.95, 0.075, 0.72, c, [((i * 7) % 3) * 0.03 - 0.03, 0.04 + i * 0.08, ((i * 5) % 3) * 0.02], pile, 0.01).rotation.y = ((i * 3) % 4) * 0.05 - 0.07);
  const mug = group(R, [2.5, DESK, 1.35]);
  mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.32, 28, 1, true), twoSided(paint("#f6f2ea", 0.3)), [0, 0.16, 0], mug);
  cyl(0.155, 0.155, 0.02, "#4a2d1c", [0, 0.26, 0], mug);
  mesh(new THREE.TorusGeometry(0.1, 0.028, 10, 24), "#f6f2ea", [0.2, 0.16, 0], mug);
  const pen = group(R, [-2.4, DESK + 0.03, 1.5], 0.5);
  link(V(-0.3, 0, 0), V(0.28, 0, 0), 0.03, "#2b2b33", pen);
  link(V(0.28, 0, 0), V(0.4, 0, 0), 0.014, GOLD, pen);

  // The case folder
  const f = group(F, [0, DESK, FOLDER_Z]);
  if (open) {
    const [w, h] = open;
    box(w, 0.03, h, "#d9b873", [0, 0.015, 0], f, 0.01);
    box(0.7, 0.025, 0.16, "#d9b873", [-w / 2 + 0.55, 0.014, -h / 2 - 0.04], f, 0.01);
  } else {
    box(1.75, 0.03, 1.25, "#d9b873", [0, 0.015, 0.45], f, 0.01);
    box(1.68, 0.03, 1.18, "#f7f1e3", [0.03, 0.04, 0.45], f, 0.006);
    box(1.75, 0.03, 1.25, "#e0c07e", [0, 0.068, 0.45], f, 0.01);
    box(0.5, 0.025, 0.14, "#d9b873", [-0.5, 0.014, -0.22], f, 0.01);
  }
  const out = new THREE.Group();
  out.add(bake(R), bake(F));
  return out;
}

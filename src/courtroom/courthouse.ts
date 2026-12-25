import * as THREE from "three";
import { V, bake, ball, box, cyl, link, mesh, paint, polygon, slab, twoSided } from "./bake";
import type { Vec } from "./bake";
import { doors } from "./room";
import { GOLD } from "./wear";

// The outside of the courthouse: the steps, the building, and the garden around it.

const WOOD = "#7c5237", STONE = "#e6dcc8", STONE2 = "#d3c6ad", STONE3 = "#f1e9d9";

function group(parent: THREE.Object3D, at: Vec, yaw = 0) {
  const g = new THREE.Group();
  g.position.set(...at);
  g.rotation.y = yaw;
  parent.add(g);
  return g;
}

function scales(parent: THREE.Object3D, at: Vec, size = 1) {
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
function lettering(text: string, w: number, h: number, color: string, at: Vec, light?: string) {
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
    cyl(0.2, 0.26, 0.2, "#2f3a36", [s * 7.2, 1.58, 1.6], R);
    cyl(0.06, 0.09, 2.1, "#2f3a36", [s * 7.2, 2.6, 1.6], R);
    ball(0.36, paint("#fff3d2", 0.4, 0, 0.35), [s * 7.2, 3.95, 1.6], R);
    cyl(0.1, 0.18, 0.1, "#2f3a36", [s * 7.2, 3.62, 1.6], R);
  }

  // Walls, doors, windows
  const z = -3;
  box(18, 7.2, 0.6, "#e9dfca", [0, TOP + 3.4, z - 0.3], R, 0.02, 1);
  box(18.2, 0.9, 0.8, STONE2, [0, TOP + 0.2, z - 0.3], R, 0.03, 1);
  for (const s of [-1, 1]) box(4, 1.4, 5.4, STONE2, [s * 9.2, 0.6, z + 1.2], R, 0.03, 1);
  // The courtroom's own doors
  const entry = group(R, [0, TOP, z + 0.05]);
  entry.scale.setScalar(1.12);
  doors(entry, [0, 0, 0], 0);
  box(0.06, 3.95, 0.12, WOOD, [0, 1.98, 0.13], entry, 0.005, 1);
  for (const s of [-1, 1]) {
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
      cyl(0.2 * k, 0.28 * k, 2.6 * k, WOOD, [s * x, 1.3 * k, zz], R);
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

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Extra, Hat, Prop } from "../game/looks";
import type { HeadShape } from "./characters";
import { V, ball, box, cyl, link, mesh, paint, roundRect, slab, tube } from "./bake";

// Hats, props and small extras. Each one is a real object from a job or a hobby, big and simple
// enough to recognize at phone size.

export const GOLD = paint("#d6a63a", 0.3, 0.75);
export const STEEL = paint("#c9ced1", 0.25, 0.8);
export const GUNMETAL = paint("#6d6f75", 0.4, 0.45);
const INK = "#2b2b33";
const WHITE = paint("#fbf8f0", 0.85);
const TAU = Math.PI * 2;

type Size = { w: number; h: number; d: number };
type Group = THREE.Object3D;

// The outline of a head at height y, seen from above, `grow` wider all around.
export interface HeadSize { w: number; h: number; d: number; r: number; shape: HeadShape }
type Outline = [x: number, z: number][];
const N = 48;
const BELL = new THREE.SplineCurve(
  [[0.42, -0.49], [0.5, -0.45], [0.52, -0.36], [0.5, 0], [0.43, 0.24], [0.27, 0.42], [0.001, 0.49]].map(([x, y]) => new THREE.Vector2(x, y)),
).getPoints(24);
function outline({ w, h, d, r, shape }: HeadSize, y: number, grow = 0): Outline {
  let hx = w / 2, hz = d / 2, corner = r;
  if (shape === "can") hz = corner = hx;
  else if (shape === "bell") {
    const i = Math.min(BELL.length - 1, Math.max(1, BELL.findIndex((q) => q.y >= y)));
    const a = BELL[i - 1], b = BELL[i];
    corner = hx = a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y);
    hz = (hx * d) / w;
  } else {
    corner = Math.sqrt(Math.max(0, r * r - Math.max(0, y - (h / 2 - r)) ** 2));
    hx -= r - corner;
    hz -= r - corner;
  }
  hx += grow;
  hz += grow;
  corner = Math.min(hx, hz, corner + grow);
  // A rounded rectangle, or an oval for the bell.
  return Array.from({ length: N }, (_, i) => {
    const a = (i / N) * TAU, c = Math.cos(a), q = Math.sin(a);
    if (shape === "bell") return [c * hx, q * hz];
    return [Math.sign(c) * (hx - corner) * Math.min(1, Math.abs(c) * 3) + c * corner, Math.sign(q) * (hz - corner) * Math.min(1, Math.abs(q) * 3) + q * corner];
  });
}
const oval = (x: number, z: number): Outline =>
  Array.from({ length: N }, (_, i) => [Math.cos((i / N) * TAU) * x, Math.sin((i / N) * TAU) * z]);

// The bare head, without its face.
export function addSkull({ w, h, d, r, shape }: HeadSize, p: ReturnType<typeof paint>, H: Group, seg = 5) {
  if (shape === "can") cyl(w / 2, w / 2, h, p, [0, 0, 0], H, 40);
  else if (shape === "bell") {
    mesh(new THREE.LatheGeometry(BELL, 36), p, [0, 0, 0], H).scale.z = d / w;
    cyl(0.42, 0.42, 0.02, p, [0, -h / 2 + 0.01, 0], H).scale.z = d / w;
  } else mesh(new RoundedBoxGeometry(w, h, d, seg, r), p, [0, 0, 0], H);
}

// The plate the face is on.
export const PLATE = "#f6f2ea";
export function addPlate({ w, h, d, r, shape }: HeadSize, H: Group) {
  const can = shape === "can", deep = r > 0.22 ? 0.2 : 0;
  const pw = w * (can || shape === "bell" ? 0.72 : 0.8), ph = h * 0.7;
  slab(roundRect(pw, ph, Math.min(0.16, ph * 0.3)), can ? 0.12 : 0.05 + deep, PLATE, [0, -0.01 * h, d / 2 - 0.02 - deep - (can ? 0.07 : 0)], H, 0.02);
}

// A solid built from outlines stacked bottom to top: [height, scale] of the same outline, shifted
// by `lean` for each unit of height, with `bend` raising parts of it.
type Layer = [y: number, scale: number];
interface Shaping { lean?: [x: number, z: number]; bend?: (x: number, z: number) => number }
function stack(o: Outline, layers: Layer[], p: ReturnType<typeof paint>, H: Group, { lean = [0, 0], bend }: Shaping = {}) {
  const at: number[] = [], index: number[] = [], y0 = layers[0][0];
  const all: Layer[] = [[y0, 0], ...layers, [layers[layers.length - 1][0], 0]];
  for (let i = 0; i + 1 < all.length; i++) {
    // Each band has its own points, so edges between bands stay crisp where they should.
    const first = at.length / 3;
    for (const [y, k] of [all[i], all[i + 1]]) {
      for (const [x, z] of o) at.push(x * k + lean[0] * (y - y0), y + (bend?.(x * k, z * k) ?? 0), z * k + lean[1] * (y - y0));
    }
    for (let j = 0; j < N; j++) {
      const a = first + j, b = first + ((j + 1) % N);
      index.push(a, a + N, b, b, a + N, b + N);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return mesh(g, p, [0, 0, 0], H);
}
// The same, but with soft edges: the layers are points on one smooth curve.
const soft = (layers: Layer[]): Layer[] =>
  new THREE.SplineCurve(layers.map(([y, k]) => new THREE.Vector2(k, y))).getPoints(20).map((q) => [q.y, Math.max(0.001, q.x)]);
const domeLayers = (y: number, h: number, steps = 9): Layer[] =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const a = (i / steps) * (Math.PI / 2);
    return [y + Math.sin(a) * h, Math.max(0.001, Math.cos(a))];
  });
const band = (o: Outline, y: number, r: number, p: ReturnType<typeof paint>, H: Group) =>
  mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(o.map(([x, z]) => V(x, y, z)), true), 64, r, 8, true), p, [0, 0, 0], H);

// How low a hat may come before it covers raised eyebrows.
const lowest = (size: HeadSize) => size.h / 2 - (size.shape === "bell" ? 0.12 : Math.max(0.05, size.r * 0.28));

// Where a hat sits. It slides down over a rounded head until the head fills it, and rests on top of
// a flat one, so the head never comes through the hat.
function seatOf(size: HeadSize, crown: Outline) {
  const top = size.h / 2, rx = Math.max(...crown.map((q) => q[0])), rz = Math.max(...crown.map((q) => q[1]));
  for (let y = lowest(size); y < top - 0.02; y += 0.01) {
    if (outline(size, y, 0.015).every(([x, z]) => (x / rx) ** 2 + (z / rz) ** 2 < 1)) return y;
  }
  return top + 0.002;
}
// Hats that sit on the head, rather than being pulled down around it.
const crownOf = ({ w, d }: HeadSize): Outline => oval(Math.min(w * 0.42, 0.45), Math.min(w * 0.42, d * 0.46));

// The line from one ear over the head to the other, `gap` away from it.
function overHead(size: HeadSize, gap: number): [x: number, y: number][] {
  // Around square corners the line needs a small curve of its own.
  const boxy = gap > 0 && (size.shape === "can" || size.r < 0.15), R = 0.15, off = 0.085;
  const side = boxy ? [0, size.h / 2 + off - R].map((y) => [size.w / 2 + off - R, y]) : Array.from({ length: 41 }, (_, i) => {
    const y = (i / 40) * size.h / 2;
    return [Math.max(...outline(size, y).map((q) => q[0])), y];
  });
  const half = Array.from({ length: 13 }, (_, i): [number, number] => {
    const a = (i / 12) * (Math.PI / 2), c = Math.cos(a), q = Math.sin(a);
    const [x, y] = side.reduce((m, s) => (s[0] * c + s[1] * q > m[0] * c + m[1] * q + 1e-6 ? s : m));
    const g = boxy ? R : gap;
    return [i === 12 ? 0 : x + c * g, y + q * g];
  });
  return [...half, ...half.slice(0, -1).reverse().map(([x, y]): [number, number] => [-x, y])];
}

export function addHat(hat: Hat, size: HeadSize, H: Group) {
  const { w, h } = size, top = h / 2;
  const edge = lowest(size);
  // Hats pulled down around the head follow its shape. Round heads narrow toward the top, so those
  // hats are sized from lower down.
  const girth = edge - (size.shape === "egg" || size.shape === "bell" ? 0.16 : 0);
  const front = (o: Outline) => Math.max(...o.map((q) => q[1]));
  const crown = crownOf(size), seat = seatOf(size, crown);
  const rx = crown[0][0], rz = front(crown);
  switch (hat) {
    case "scarf": {
      const y = paint("#e9b93d", 0.85);
      // It follows the head: above the face plate in front, and down at the back.
      const steps = 14, at: number[] = [], index: number[] = [], hem: THREE.Vector3[] = [];
      for (let t = 0; t <= steps; t++) for (let k = 0; k < N; k++) {
        const back = Math.min(1, Math.max(0, (0.3 - Math.sin((k / N) * TAU)) / 1.1));
        const low = top - 0.08 - 0.36 * back * back * (3 - 2 * back);
        const u = low + (top - low) * Math.sin((t / steps) * (Math.PI / 2));
        const [x, z] = t === steps ? [0, 0] : outline(size, u, 0.045)[k];
        at.push(x, u + 0.05 * (t / steps), z);
        if (t === 0) hem.push(V(x, u, z));
        if (t < steps) {
          const a = t * N + k, b = t * N + ((k + 1) % N);
          index.push(a, a + N, b, b, a + N, b + N);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
      g.setIndex(index);
      g.computeVertexNormals();
      mesh(g, y, [0, 0, 0], H);
      mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hem, true), 64, 0.045, 8, true), y, [0, 0, 0], H);
      const k = V(0.1, top + 0.1, 0.12);
      for (const s of [-1, 1]) ball(0.13, y, [k.x + s * 0.12, k.y + 0.02, k.z], H, [1, 0.6, 0.6]).rotation.z = s * 0.5;
      ball(0.075, y, k.toArray(), H);
      break;
    }
    case "chefHat": {
      stack(crown, [[seat, 0.98], [seat + 0.3, 1.04]], WHITE, H);
      const y = seat + 0.42;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU;
        ball(rx * 0.62, WHITE, [Math.cos(a) * rx * 0.68, y, Math.sin(a) * rz * 0.66], H);
      }
      ball(rx * 0.8, WHITE, [0, y + 0.1, 0], H);
      break;
    }
    case "headMirror": {
      const y = edge + 0.035, o = outline(size, y, 0.02);
      band(o, y, 0.04, paint("#3a3a44"), H);
      const m = new THREE.Group();
      m.position.set(0, y + 0.13, front(o) + 0.06);
      m.rotation.x = -0.12;
      H.add(m);
      link(V(0, y, front(o)), V(0, y + 0.12, front(o) + 0.03), 0.03, INK, H);
      cyl(0.16, 0.16, 0.04, paint("#dfe8ec", 0.15, 0.8), [0, 0, 0], m).rotation.x = Math.PI / 2;
      cyl(0.045, 0.045, 0.05, INK, [0, 0, 0.012], m).rotation.x = Math.PI / 2;
      break;
    }
    case "hardHat": {
      const p = paint("#f08a2c", 0.45);
      const o = outline(size, girth, 0.05), f = front(o);
      const tall = top - edge + 0.3;
      stack(o, domeLayers(edge, tall), p, H);
      stack(o, [[edge - 0.02, 1.1], [edge + 0.03, 1.08]], p, H);
      ball(0.3, p, [0, edge + 0.01, f * 0.95], H, [1.1, 0.09, 0.75]);
      stack(oval(0.08, f + 0.01), domeLayers(edge + 0.02, tall + 0.02), p, H);
      break;
    }
    case "policeCap": {
      const p = paint("#24344f", 0.8);
      const o = outline(size, girth, 0.02), f = front(o);
      const y = Math.max(edge + 0.2, top + 0.03);
      stack(o, [[edge, 1], [y, 1]], paint("#17202f", 0.7), H);
      stack(o, [[y, 1.02], [y + 0.12, 1.24], [y + 0.16, 1.2], [y + 0.2, 0.9]], p, H);
      ball(0.36, paint("#14141a", 0.7), [0, edge + 0.02, f * 0.92], H, [1, 0.08, 0.68]).rotation.x = 0.14;
      cyl(0.085, 0.085, 0.03, GOLD, [0, edge + 0.13, f + 0.015], H).rotation.x = Math.PI / 2;
      break;
    }
    case "beret": {
      const p = paint("#8e2f4f", 0.9);
      stack(crown, soft([[seat, 0.98], [seat + 0.06, 1.24], [seat + 0.15, 1.3], [seat + 0.25, 0.9], [seat + 0.29, 0.001]]), p, H, {
        lean: [0.35, -0.1], bend: (x) => -x * 0.12 + 0.12 * rx,
      });
      stack(crown, [[seat, 1.0], [seat + 0.06, 1.0]], paint("#6f2440", 0.9), H);
      cyl(0.02, 0.025, 0.1, p, [0.1, seat + 0.36, -0.03], H);
      break;
    }
    case "topHat": {
      const p = paint(INK, 0.6);
      stack(crown, [[seat, 1.42], [seat + 0.05, 1.42]], p, H);
      stack(crown, [[seat, 0.98], [seat + 0.6, 1.06]], p, H);
      stack(crown, [[seat + 0.05, 1.02], [seat + 0.18, 1.03]], paint("#7f2129", 0.7), H);
      break;
    }
    case "flatCap": {
      const p = paint("#8a7a5c", 0.95);
      stack(crown, soft([[seat, 1.02], [seat + 0.06, 1.2], [seat + 0.16, 1.2], [seat + 0.28, 0.8], [seat + 0.33, 0.001]]), p, H, { lean: [0, 0.3] });
      ball(rx, paint("#766749", 0.95), [0, seat + 0.055, rz], H, [1, 0.11, 0.72]);
      break;
    }
    case "cowboyHat": {
      const p = paint("#a87443", 0.85);
      // The brim curls up at the sides.
      const curl = (x: number) => Math.max(0, Math.abs(x) / rx - 0.9) ** 2 * 0.36;
      stack(crown, [[seat, 1], [seat, 1.35], [seat, 1.6], [seat, 1.8], [seat + 0.045, 1.8], [seat + 0.045, 1.6], [seat + 0.045, 1.35], [seat + 0.045, 1]], p, H, { bend: curl });
      stack(crown, [[seat, 1], [seat + 0.42, 0.8]], p, H);
      for (const s of [-1, 1]) ball(rx * 0.42, p, [s * rx * 0.38, seat + 0.42, 0], H, [1, 0.6, 1.6]);
      stack(crown, [[seat + 0.045, 1.02], [seat + 0.13, 0.99]], paint("#5a3a20"), H);
      break;
    }
    case "sunHat": {
      const p = paint("#e6cf94", 0.95);
      stack(crown, [[seat, 1.85], [seat + 0.045, 1.8]], p, H);
      stack(crown, domeLayers(seat, 0.4), p, H);
      stack(crown, [[seat + 0.04, 1.03], [seat + 0.14, 1.0]], paint("#d98aa6", 0.8), H);
      break;
    }
    case "beanie": {
      const p = paint("#3f7d6d", 0.95), pale = paint("#e8e0cc", 0.95);
      const o = outline(size, girth, 0.02);
      stack(o, domeLayers(edge, top - edge + 0.26), p, H);
      band(o, edge + 0.065, 0.065, pale, H);
      ball(0.12, pale, [0, top + 0.33, 0], H);
      break;
    }
    case "bow": {
      const p = paint("#d9557a", 0.8), x = w * 0.2;
      const over = overHead(size, 0).filter((q) => q[0] >= 0 && q[1] > 0);
      const i = over.findIndex((q) => q[0] <= x), a = over[Math.max(0, i - 1)], b = over[i];
      const y = a[1] + ((b[1] - a[1]) * (a[0] - x)) / (a[0] - b[0] || 1);
      const g = new THREE.Group();
      g.position.set(x, y - (size.r > 0.2 ? 0.03 : 0), 0.08);
      g.rotation.z = -Math.atan2(b[1] - a[1], a[0] - b[0]);
      H.add(g);
      for (const s of [-1, 1]) {
        const o = mesh(new THREE.ConeGeometry(0.15, 0.32, 18), p, [s * 0.16, 0.14, 0], g);
        o.rotation.z = s * (Math.PI / 2);
        o.scale.z = 0.6;
      }
      ball(0.085, p, [0, 0.12, 0], g, [0.9, 1.4, 0.9]);
      break;
    }
    case "graduationCap": {
      const p = paint(INK, 0.8), y = Math.max(seat + 0.2, top + 0.14), half = 0.6;
      stack(crown, [[seat, 1], [y, 1]], p, H);
      box(half * 2 / Math.SQRT2 * 1.15, 0.05, half * 2 / Math.SQRT2 * 1.15, p, [0, y + 0.02, 0], H, 0.02).rotation.y = Math.PI / 4;
      const x = half * 0.86;
      link(V(0, y + 0.06, 0), V(x, y + 0.06, 0.18), 0.015, GOLD, H);
      link(V(x, y + 0.06, 0.18), V(x + 0.02, y - 0.16, 0.19), 0.02, GOLD, H);
      ball(0.05, GOLD, [x + 0.02, y - 0.2, 0.19], H, [1, 1.6, 1]);
      break;
    }
    case "headphones": {
      const p = paint("#26262e", 0.45);
      // The band goes into the top of each ear cup.
      const arch = overHead(size, 0.07).filter((q) => q[1] > 0.2 && q[0] !== 0), cup = w / 2 + 0.08;
      tube([[cup, 0.14, 0], ...arch.map(([x, y]): [number, number, number] => [x, y, 0]), [-cup, 0.14, 0]], 0.055, p, H, 48);
      for (const s of [-1, 1]) {
        cyl(0.24, 0.24, 0.16, p, [s * (w / 2 + 0.08), 0, 0], H).rotation.z = Math.PI / 2;
        cyl(0.15, 0.15, 0.18, paint("#d5635a"), [s * (w / 2 + 0.085), 0, 0], H).rotation.z = Math.PI / 2;
      }
      break;
    }
  }
}

export function addExtra(extra: Extra | "goldGlasses", { w, h }: Size, zf: number, H: Group, body: Group) {
  if (extra === "glasses" || extra === "goldGlasses") {
    const p = extra === "goldGlasses" ? GOLD : paint("#33333c", 0.35);
    const r = extra === "goldGlasses" ? 0.17 : 0.155;
    for (const s of [-1, 1]) mesh(new THREE.TorusGeometry(r, 0.02, 8, 32), p, [s * w * 0.2, 0.03 * h, zf + 0.09], H);
    const x = w * 0.2 - r + 0.005;
    if (x > 0.01) link(V(-x, 0.05 * h, zf + 0.09), V(x, 0.05 * h, zf + 0.09), 0.016, p, H);
  }
  if (extra === "mustache") {
    const p = paint("#4a3426", 0.9);
    for (const s of [-1, 1]) ball(0.11, p, [s * 0.085, -0.095 * h, zf + 0.05], H, [1, 0.42, 0.35]).rotation.z = -s * 0.3;
  }
  if (extra === "bowTie") {
    const p = paint("#7a4fa0", 0.8);
    for (const s of [-1, 1]) {
      const o = mesh(new THREE.ConeGeometry(0.1, 0.2, 14), p, [s * 0.1, 0.95, 0.35], body);
      o.rotation.z = s * (Math.PI / 2);
      o.scale.z = 0.5;
    }
    ball(0.05, p, [0, 0.95, 0.36], body);
  }
  if (extra === "pearls") {
    for (let i = 0; i < 17; i++) {
      const a = (i / 17) * TAU;
      ball(0.05, paint("#f6efe2", 0.25), [Math.sin(a) * 0.3, 1.02 - 0.09 * (1 + Math.cos(a)), 0.05 + Math.cos(a) * 0.32], body, undefined, 10);
    }
  }
}

// Things worn on the chest instead of held.
export function addWornProp(prop: Prop, body: Group) {
  if (prop === "stethoscope") {
    const p = paint(INK);
    tube([[-0.2, 1.08, 0.2], [-0.24, 0.8, 0.36], [-0.05, 0.62, 0.4], [0.02, 0.28, 0.4]], 0.03, p, body);
    tube([[0.2, 1.08, 0.2], [0.24, 0.85, 0.36], [0.08, 0.65, 0.4], [0, 0.55, 0.4]], 0.03, p, body);
    cyl(0.09, 0.09, 0.05, STEEL, [0.02, 0.24, 0.4], body).rotation.x = Math.PI / 2;
  }
  if (prop === "lanyard") {
    const p = paint("#2c7a8c", 0.8);
    link(V(-0.22, 1.05, 0.26), V(0, 0.62, 0.37), 0.022, p, body);
    link(V(0.22, 1.05, 0.26), V(0, 0.62, 0.37), 0.022, p, body);
    slab(roundRect(0.3, 0.38, 0.04), 0.02, WHITE, [0, 0.4, 0.37], body, 0.006);
    slab(roundRect(0.22, 0.05, 0.01), 0.01, p, [0, 0.52, 0.395], body, 0.002);
    ball(0.055, GUNMETAL, [0, 0.42, 0.395], body, [1, 1, 0.3]);
    ball(0.085, GUNMETAL, [0, 0.31, 0.395], body, [1, 0.6, 0.2]);
  }
}
export const isWorn = (p?: string) => p === "stethoscope" || p === "lanyard";

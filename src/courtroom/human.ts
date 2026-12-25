import * as THREE from "three";
import type { Character, Face, Pose } from "./characters";
import { V, bake, ball, box, cyl, link, mesh, paint } from "./bake";
import type { Vec } from "./bake";
import { GOLD } from "./wear";

// People. They have the same poses and faces as the robots and are as tall, so every camera and
// piece of furniture fits both, but nothing of the body is shared: people have shoulders, necks,
// noses, hair and fingers. robot.ts calls these builders for any character with a `person`.
// Heights are measured from the hips, like the robots'. The floor is at -LEG.

const LEG = 0.62;
const INK = "#17171d";
const SHIRT = "#fbf8f0";
const TROUSERS = "#2a2a33";
const SHOES = "#2b221d";
const TAU = Math.PI * 2;

export type HairStyle = "bun" | "curls" | "bob" | "crop" | "ponytail" | "swept";
export interface Person {
  skin: string;
  hair: string;
  style: HairStyle;
  lips: string;
  face: number; // how wide the face is
  jaw: number; // how square the jaw is
  shoulders: number;
  waist: number;
  beard?: boolean;
  glasses?: boolean;
  lashes?: boolean;
  rolledSleeves?: boolean;
}

type Paint = ReturnType<typeof paint> | string;
type Group = THREE.Object3D;

// ---- Shapes ----

// A smooth solid described by its outline at a few heights: [y, half width, half depth, z of the middle].
type Ring = [y: number, w: number, d: number, z: number];
class Solid {
  private rings: Ring[];
  private round: number;
  constructor(rings: Ring[], round = 2.3) {
    this.rings = rings; // from the bottom up
    this.round = round; // 2 is an oval, and more is squarer
  }
  at(y: number): Ring {
    const r = this.rings, n = r.length - 1;
    if (y <= r[0][0]) return r[0];
    if (y >= r[n][0]) return r[n];
    const i = r.findIndex((q) => q[0] > y) - 1;
    const [a, b, c, d] = [r[Math.max(0, i - 1)], r[i], r[i + 1], r[Math.min(n, i + 2)]];
    const span = c[0] - b[0], t = (y - b[0]) / span;
    const curve = (k: 1 | 2 | 3) => {
      // Slopes that never overshoot, so the outline has no bumps between the rings.
      const before = b === a ? null : (b[k] - a[k]) / (b[0] - a[0]);
      const here = (c[k] - b[k]) / span;
      const after = c === d ? null : (d[k] - c[k]) / (d[0] - c[0]);
      const slope = (p: number | null, q: number | null) => (p == null || q == null ? here : p * q <= 0 ? 0 : (2 * p * q) / (p + q));
      const m0 = slope(before, here) * span, m1 = slope(here, after) * span;
      const t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * c[k] + (t3 - t2) * m1;
    };
    return [y, curve(1), curve(2), curve(3)];
  }
  // The point at `angle` around from the front.
  point(angle: number, y: number, grow = 0): Vec {
    const [, w, d, z] = this.at(y), s = Math.sin(angle), c = Math.cos(angle), e = 2 / this.round;
    return [Math.sign(s) * Math.abs(s) ** e * (w + grow), y, z + Math.sign(c) * Math.abs(c) ** e * (d + grow)];
  }
  // How far forward the front surface is at (x, y).
  front(x: number, y: number): number {
    const [, w, d, z] = this.at(y);
    return z + d * Math.max(0, 1 - Math.min(1, Math.abs(x) / w) ** this.round) ** (1 / this.round);
  }
  build(p: Paint, parent: Group, rows = 26, cols = 40) {
    const lo = this.rings[0][0], hi = this.rings[this.rings.length - 1][0];
    return grid(rows, cols, (v, u) => {
      const y = lo + (hi - lo) * (0.5 - Math.cos(v * Math.PI) / 2);
      return this.point(u * TAU, y);
    }, p, parent, true);
  }
}

// A surface through rows of points. A closed one wraps around and gets a lid at each end.
function grid(rows: number, cols: number, at: (v: number, u: number) => Vec, p: Paint, parent: Group, closed = false) {
  const pos: number[] = [], index: number[] = [], across = closed ? cols : cols + 1;
  for (let i = 0; i <= rows; i++) for (let j = 0; j < across; j++) pos.push(...at(i / rows, j / cols));
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const a = i * across + j, b = i * across + ((j + 1) % across);
      index.push(a, b, a + across, b, b + across, a + across);
    }
  }
  if (closed) {
    for (const [row, up] of [[0, false], [rows, true]] as const) {
      const c = pos.length / 3, mid = [0, 0, 0];
      for (let j = 0; j < across; j++) for (let k = 0; k < 3; k++) mid[k] += pos[(row * across + j) * 3 + k] / across;
      pos.push(...mid);
      for (let j = 0; j < cols; j++) {
        const a = row * across + j, b = row * across + ((j + 1) % cols);
        index.push(...(up ? [a, b, c] : [b, a, c]));
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return mesh(g, p, [0, 0, 0], parent);
}

// A piece of cloth, or a mouth, lying on the front of a solid. Each row is [y, left edge, right edge].
type Row = [y: number, from: number, to: number];
function patch(on: Solid, rows: Row[], lift: number, p: Paint, parent: Group) {
  const list = rows[0][0] < rows[rows.length - 1][0] ? rows : [...rows].reverse();
  const steps = 5, n = (list.length - 1) * steps, cols = 10;
  return grid(n + 2, cols + 2, (v, u) => {
    const i = Math.min(n, Math.max(0, Math.round(v * (n + 2)) - 1)), j = Math.round(u * (cols + 2)) - 1;
    const k = Math.min(list.length - 2, Math.floor(i / steps)), t = i / steps - k;
    const [y, from, to] = [0, 1, 2].map((q) => list[k][q] + (list[k + 1][q] - list[k][q]) * t);
    const x = from + (to - from) * Math.min(1, Math.max(0, j / cols));
    const rim = j < 0 || j > cols || v === 0 || v === 1;
    return [x, y, on.front(x, y) + (rim ? -0.01 : lift)];
  }, p, parent);
}
const mirrored = (rows: Row[], s: number): Row[] => (s > 0 ? rows : rows.map(([y, a, b]) => [y, -b, -a]));

// A tapering limb that bends smoothly at the joint.
function limb(a: THREE.Vector3, joint: THREE.Vector3, b: THREE.Vector3, radii: [number, number, number], p: Paint, parent: Group, bend = 0.13, until = 1) {
  const into = joint.clone().lerp(a, bend / joint.distanceTo(a)), out = joint.clone().lerp(b, bend / joint.distanceTo(b));
  const corner = new THREE.QuadraticBezierCurve3(into, joint, out);
  const points: THREE.Vector3[] = [];
  for (let i = 0; i < 6; i++) points.push(a.clone().lerp(into, i / 6));
  for (let i = 0; i < 8; i++) points.push(corner.getPoint(i / 8));
  for (let i = 0; i <= 6; i++) points.push(out.clone().lerp(b, i / 6));
  points[0].addScaledVector(joint.clone().sub(a).normalize(), -radii[0]); // room for the rounded top
  const curve = new THREE.CatmullRomCurve3(points.slice(0, Math.round(points.length * until)));
  const cap = 7, rows = 24, cols = 18, start = radii[0] / curve.getLength();
  const along = Array.from({ length: rows + 1 }, (_, i) =>
    i < cap ? start * (1 - Math.cos(((i / cap) * Math.PI) / 2)) : start + ((1 - start) * (i - cap)) / (rows - cap));
  // One frame carried along the curve, so the skin never twists.
  const normal = V(0, 0, 1);
  return grid(rows, cols, (v, u) => {
    const i = Math.round(v * rows), k = along[i], c = curve.getPointAt(k), way = curve.getTangentAt(k);
    const n = normal.clone().addScaledVector(way, -normal.dot(way)).normalize(), m = way.clone().cross(n);
    const w = Math.max(0, (k - start) / (1 - start)) * until, dome = i < cap ? Math.sqrt(1 - (1 - k / start) ** 2) : 1;
    const r = dome * (w < 0.5 ? radii[0] + (radii[1] - radii[0]) * w * 2 : radii[1] + (radii[2] - radii[1]) * (w * 2 - 1));
    c.addScaledVector(n, Math.cos(u * TAU) * r).addScaledVector(m, Math.sin(u * TAU) * r);
    return [c.x, c.y, c.z];
  }, p, parent, true);
}

// ---- Head ----

const EYE_Y = -0.015;
export const HEAD_Y = 1.83; // the middle of the head

function skull(p: Person): Solid {
  const f = p.face, j = p.jaw;
  return new Solid([
    [-0.37, 0.05 * f, 0.05, 0.13], [-0.355, 0.115 * f * j, 0.115, 0.115], [-0.3, 0.185 * f * j, 0.2, 0.07],
    [-0.2, 0.245 * f * j ** 0.5, 0.265, 0.025], [-0.05, 0.28 * f, 0.3, 0], [0.1, 0.29 * f, 0.315, -0.01],
    [0.22, 0.27 * f, 0.295, -0.02], [0.32, 0.18 * f, 0.2, -0.03], [0.365, 0.06 * f, 0.07, -0.03], [0.37, 0.004, 0.004, -0.03],
  ]);
}

export function humanHead(p: Person): THREE.Group {
  const H = new THREE.Group(), s = skull(p), skin = paint(p.skin, 0.62);
  s.build(skin, H, 40, 60);
  // Nose: a small wedge, rounder at the tip.
  const nose = s.front(0, -0.09);
  link(V(0, 0.0, s.front(0, 0) - 0.02), V(0, -0.085, nose + 0.022), 0.026, skin, H, 12);
  ball(0.036, skin, [0, -0.095, nose + 0.018], H, [1.05, 0.85, 0.95], 16);
  for (const a of [-1, 1]) {
    const [x] = s.point(Math.PI / 2, -0.03);
    const ear = ball(1, skin, [a * (x + 0.012), -0.035, -0.02], H, [0.032, 0.085, 0.058], 16);
    ear.rotation.set(-0.12, a * 0.35, a * -0.12);
    ball(1, paint(shade(p.skin, 0.82), 0.7), [a * (x + 0.034), -0.03, -0.004], H, [0.012, 0.045, 0.028], 12);
  }
  if (p.beard) beard(p, s, H);
  if (p.glasses) {
    for (const a of [-1, 1]) {
      const x = a * 0.115 * p.face, z = s.front(x, EYE_Y) + 0.045;
      const rim = mesh(new THREE.TorusGeometry(0.082, 0.011, 8, 28), "#2b2b33", [x, EYE_Y, z], H);
      rim.rotation.y = a * 0.22;
      link(V(a * 0.19 * p.face, EYE_Y + 0.02, z - 0.02), V(a * 0.292 * p.face, EYE_Y + 0.02, 0), 0.009, "#2b2b33", H, 8);
    }
    link(V(-0.036, EYE_Y + 0.015, nose + 0.03), V(0.036, EYE_Y + 0.015, nose + 0.03), 0.01, "#2b2b33", H, 8);
  }
  hair(p, s, H);
  return H;
}

const shade = (color: string, by: number) => `#${new THREE.Color(color).multiplyScalar(by).getHexString()}`;

// Hair that lies on the head: it grows from the hairline, given as [degrees from the front, height],
// up to the crown. `side` is for a hairline that differs left and right.
type Line = [degrees: number, y: number][];
function shell(on: Solid, line: Line, thick: (angle: number, y: number, groove: number) => number, p: Paint, H: Group, rows = 16, cols = 72) {
  const edge = (u: number) => {
    let a = u * 360;
    if (a > 180) a -= 360;
    const full = line[0][0] < 0 ? line : [...[...line].reverse().map(([d, y]) => [-d, y] as [number, number]), ...line];
    const i = Math.max(1, full.findIndex((q) => q[0] >= a)), [x0, y0] = full[i - 1], [x1, y1] = full[i];
    const t = x1 === x0 ? 0 : (a - x0) / (x1 - x0), k = t * t * (3 - 2 * t);
    return y0 + (y1 - y0) * k;
  };
  const top = 0.368;
  return grid(rows + 1, cols, (v, u) => {
    const i = Math.round(v * (rows + 1)), angle = u * TAU, from = edge(u);
    if (i === 0) return on.point(angle, from, -0.03); // tucked into the head, so the edge looks thick
    const k = (i - 1) / rows, y = from + (top - from) * Math.sin((k * Math.PI) / 2);
    const g = thick(angle, y, 1 - k ** 3) * Math.min(1, 0.3 + k * 3.5);
    const q = on.point(angle, y, g);
    q[1] += g * Math.max(0, (y - 0.12) / 0.25) ** 2;
    return q;
  }, p, H, true);
}

function hair(p: Person, s: Solid, H: Group) {
  const c = paint(p.hair, 0.66), dark = paint(shade(p.hair, 0.8), 0.7);
  switch (p.style) {
    case "bun": {
      // Combed back smooth, with the strands showing as shallow grooves.
      shell(s, [[0, 0.225], [35, 0.2], [62, 0.09], [78, 0.02], [96, -0.02], [115, -0.13], [150, -0.24], [180, -0.25]],
        (a, _, groove) => 0.045 + 0.006 * groove * Math.cos(a * 22), c, H, 18, 132);
      ball(0.175, c, [0, 0.43, -0.17], H, [1, 0.88, 1], 28);
      const tie = mesh(new THREE.TorusGeometry(0.1, 0.03, 10, 28), dark, [0, 0.335, -0.13], H);
      tie.rotation.x = Math.PI / 2 - 0.35;
      break;
    }
    case "curls": {
      const line: Line = [[0, 0.17], [40, 0.15], [62, 0.06], [80, 0.05], [100, -0.02], [125, -0.15], [180, -0.24]];
      shell(s, line, () => 0.07, c, H);
      // Loose curls all over, on a spiral so they're even without lining up.
      const n = 74;
      for (let i = 0; i < n; i++) {
        const y = 0.4 - (i / n) * 0.62, a = i * 2.39996, deg = Math.abs(((a * 180) / Math.PI + 180) % 360 - 180);
        const k = line.findIndex((q) => q[0] >= deg), low = k < 1 ? line[0][1] : line[k][1];
        if (y < low + 0.035) continue;
        const [x, , z] = s.point(a, Math.min(y, 0.33), 0.055), r = 0.088 + 0.022 * Math.sin(i * 5.1);
        const o = ball(r, i % 3 ? c : dark, [x, y + 0.04, z], H, [1, 0.86, 1], 14);
        o.rotation.set(i, i * 2, 0);
      }
      break;
    }
    case "bob": {
      const long = new Solid([[-0.42, 0.33 * p.face, 0.27, -0.06], [-0.3, 0.345 * p.face, 0.31, -0.04], [-0.05, 0.315 * p.face, 0.32, -0.02],
        [0.1, 0.3 * p.face, 0.32, -0.015], [0.22, 0.275 * p.face, 0.3, -0.02], [0.32, 0.185 * p.face, 0.205, -0.03], [0.365, 0.06, 0.07, -0.03], [0.37, 0.004, 0.004, -0.03]]);
      shell(long, [[0, 0.12], [38, 0.1], [50, 0.02], [58, -0.36], [75, -0.4], [120, -0.41], [180, -0.42]],
        (a, _, groove) => 0.05 + 0.005 * groove * Math.cos(a * 20), c, H, 22, 120);
      break;
    }
    case "crop":
      shell(s, [[0, 0.215], [38, 0.205], [52, 0.13], [66, 0.06], [82, 0.0], [100, -0.03], [130, -0.16], [180, -0.2]], (_, y) => 0.012 + 0.035 * Math.max(0, y / 0.37), c, H);
      break;
    case "ponytail": {
      shell(s, [[0, 0.27], [22, 0.2], [46, 0.125], [66, 0.03], [80, -0.02], [96, -0.03], [120, -0.14], [180, -0.22]], (a, _, groove) => 0.045 + 0.006 * groove * Math.cos(a * 20) - 0.022 * Math.exp(-((a / 0.09) ** 2)) - 0.022 * Math.exp(-(((a - TAU) / 0.09) ** 2)), c, H, 18, 120);
      // A loose lock in front of each ear.
      for (const a of [-1, 1]) {
        const lock = [[68, 0.1], [77, -0.06], [66, -0.2]].map(([d, y]) => V(...s.point((a * d * Math.PI) / 180, y, 0.004)));
        limb(lock[0], lock[1], lock[2], [0.034, 0.028, 0.01], c, H, 0.06);
      }
      const tail = new THREE.CatmullRomCurve3([V(0, 0.14, -0.3), V(0.02, 0.17, -0.45), V(0.05, 0.0, -0.56), V(0.03, -0.22, -0.52), V(0.06, -0.42, -0.56)]);
      const rows = 22, cols = 24, f = tail.computeFrenetFrames(rows);
      grid(rows, cols, (v, u) => {
        const i = Math.round(v * rows), q = tail.getPointAt(v), a = u * TAU;
        const r = (0.05 + 0.1 * Math.sin(Math.min(1, v * 1.9) * Math.PI * 0.5)) * (1 - v ** 4 * 0.85) * (1 + 0.05 * Math.cos(a * 6));
        q.addScaledVector(f.normals[i], Math.cos(a) * r).addScaledVector(f.binormals[i], Math.sin(a) * r);
        return [q.x, q.y, q.z];
      }, c, H, true);
      mesh(new THREE.TorusGeometry(0.055, 0.024, 8, 20), dark, [0, 0.155, -0.37], H).rotation.x = 0.2;
      break;
    }
    case "swept": {
      // Parted on one side and combed over, with the height at the front.
      const line: Line = [[-180, -0.2], [-130, -0.14], [-100, 0], [-82, 0.02], [-64, 0.08], [-40, 0.2], [0, 0.2], [30, 0.16], [52, 0.11], [66, 0.05], [82, 0.0], [100, -0.02], [130, -0.15], [180, -0.2]];
      shell(s, line, (a, y, groove) => {
        const front = Math.max(0, Math.cos(a - 0.3)) * Math.max(0, y / 0.3);
        return 0.035 + 0.08 * front + 0.006 * groove * Math.cos(a * 14 + y * 18);
      }, c, H, 22, 120);
      break;
    }
  }
}

function beard(p: Person, s: Solid, H: Group) {
  const c = paint(p.hair, 0.8);
  // Around the jaw from ear to ear, leaving the mouth clear.
  grid(12, 48, (v, u) => {
    const a = (u - 0.5) * Math.PI * 1.04, side = Math.abs(a) / (Math.PI / 2);
    const top = side < 0.36 ? -0.255 : -0.255 + 0.235 * ((side - 0.36) / 0.64) ** 0.8, low = -0.369 + 0.13 * side ** 3;
    const k = Math.min(1, Math.max(0, (v * 12 - 1) / 10)), rim = v === 0 || v === 1;
    return s.point(a, low + (top - low) * k, rim ? -0.02 : 0.022 - 0.012 * k);
  }, c, H);
  for (const a of [-1, 1]) {
    const pts: Vec[] = [[0.012 * a, -0.142, 0], [0.06 * a, -0.15, 0], [0.105 * a, -0.19, 0]];
    link(V(pts[0][0], pts[0][1], s.front(...(pts[0].slice(0, 2) as [number, number]))), V(pts[1][0], pts[1][1], s.front(pts[1][0], pts[1][1])), 0.017, c, H, 8);
    link(V(pts[1][0], pts[1][1], s.front(pts[1][0], pts[1][1])), V(pts[2][0], pts[2][1], s.front(pts[2][0], pts[2][1])), 0.015, c, H, 8);
  }
}

// ---- Face parts, in the head's own measurements. The eyes hang from EYE_Y so they can blink. ----

export const humanEyeY = EYE_Y;

export function humanEyes(g: Group, p: Person, size: number) {
  const s = skull(p), ex = 0.115 * p.face, w = 0.041 * size, h = 0.064 * size;
  for (const a of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(a * ex, 0, s.front(ex, EYE_Y) + 0.001);
    eye.rotation.y = a * 0.24;
    g.add(eye);
    ball(1, paint(INK, 0.25), [0, 0, 0], eye, [w, h, 0.022]);
    ball(1, paint("#ffffff", 1, 0, 1), [w * 0.32, h * 0.4, 0.02], eye, [w * 0.32, h * 0.28, 0.008], 12);
    if (p.lashes) link(V(a * w * 0.72, h * 0.72, 0.004), V(a * (w * 0.8 + 0.016), h * 0.8 + 0.006, -0.004), 0.0075, INK, eye, 8);
  }
}
export function humanBrows(g: Group, p: Person, f: Face) {
  const s = skull(p), [angle, lift] = f.brow ?? [0, 0], c = paint(shade(p.hair, 0.85), 0.8);
  for (const a of [-1, 1]) {
    const y = EYE_Y + 0.064 * f.eye + 0.047 + lift * 0.6, t = angle * a, x = a * 0.12 * p.face;
    const pts = [-1, 0, 1].map((k) => {
      const px = x + k * 0.058 * Math.cos(t), py = y + k * 0.058 * Math.sin(t) + (k ? 0 : 0.008);
      return V(px, py, s.front(px, py) + 0.006);
    });
    link(pts[0], pts[1], 0.0145, c, g, 8);
    link(pts[1], pts[2], 0.0145, c, g, 8);
  }
}
export function humanMouth(g: Group, p: Person, mouth: Face["mouth"]) {
  const s = skull(p), y = -0.2, ink = paint(shade(p.lips, 0.42), 0.6), lips = paint(p.lips, 0.6);
  const line = (pts: [number, number][], r: number, c = ink) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, q]) => V(x, y + q, s.front(x, y + q) + 0.002)));
    mesh(new THREE.TubeGeometry(curve, 20, r, 8), c, [0, 0, 0], g);
    for (const e of [0, 1]) ball(r, c, curve.getPoint(e).toArray(), g, undefined, 8);
  };
  // An oval or a D, `h` tall and `w` wide, lying on the face.
  const hole = (w: number, up: number, down: number, dy: number, c: Paint, lift: number, square = 2) => {
    const rows: Row[] = [];
    for (let i = 0; i <= 10; i++) {
      const t = -1 + i / 5, half = Math.max(0.002, w * (1 - Math.abs(t) ** square) ** (1 / square));
      rows.push([y + dy + (t > 0 ? t * up : t * down), -half, half]);
    }
    patch(s, rows, lift, c, g);
  };
  if (mouth === "flat") line([[-0.06, 0.002], [0, -0.003], [0.06, 0.002]], 0.0095);
  if (mouth === "small") line([[-0.034, 0], [0, 0.002], [0.034, 0]], 0.011);
  if (mouth === "smile") line([[-0.085, 0.022], [-0.045, -0.006], [0, -0.016], [0.045, -0.006], [0.085, 0.022]], 0.0105);
  if (mouth === "wobble") line([[-0.08, -0.01], [-0.042, 0.014], [0, -0.01], [0.042, 0.014], [0.08, -0.012]], 0.0105);
  if (mouth === "o") hole(0.045, 0.055, 0.055, -0.01, ink, 0.004);
  if (mouth === "open") {
    hole(0.082, 0.03, 0.052, 0, ink, 0.004, 2.4);
    hole(0.05, 0.014, 0.014, -0.034, "#d5635a", 0.008);
  }
  if (mouth === "shout") {
    hole(0.105, 0.05, 0.085, 0.004, ink, 0.004, 2.8);
    hole(0.08, 0.012, 0.012, 0.037, "#ffffff", 0.008, 3);
    hole(0.06, 0.018, 0.018, -0.056, "#d5635a", 0.008);
  }
  if (mouth === "flat" || mouth === "small") line([[-0.03, -0.028], [0, -0.031], [0.03, -0.028]], 0.008, lips);
}

// ---- Body ----

function torso(p: Person): Solid {
  const s = p.shoulders, w = p.waist;
  return new Solid([
    [0.2, 0.33 * w, 0.225, 0], [0.4, 0.335 * w, 0.22, 0], [0.7, 0.29 * w, 0.195, 0.005], [0.95, 0.335 * s, 0.22, 0.01],
    [1.1, 0.39 * s, 0.215, 0], [1.22, 0.395 * s, 0.17, -0.01], [1.3, 0.3 * s, 0.145, -0.015], [1.345, 0.19, 0.14, -0.012], [1.36, 0.15, 0.128, -0.012],
  ], 2.5);
}

export function humanBody(c: Character): THREE.Group {
  const p = c.person!, b = new THREE.Group(), t = torso(p), cloth = paint(c.jacket!, 0.8), lapel = paint(c.lapel!, 0.8);
  for (const s of [-1, 1]) {
    limb(V(s * 0.15 * p.waist, 0.34, 0), V(s * 0.165, -0.08, 0.02), V(s * 0.18, -LEG + 0.1, -0.01), [0.158 * p.waist, 0.132, 0.112], paint(TROUSERS, 0.85), b, 0.1);
    const shoe = new THREE.Group();
    shoe.position.set(s * 0.19, -LEG, 0.05);
    shoe.rotation.y = s * 0.12;
    b.add(shoe);
    new Solid([[0, 0.092, 0.2, 0.03], [0.03, 0.095, 0.205, 0.03]]).build("#1b1613", shoe, 2, 28);
    new Solid([[0.03, 0.09, 0.2, 0.03], [0.07, 0.09, 0.195, 0.025], [0.11, 0.08, 0.15, -0.01], [0.17, 0.075, 0.09, -0.05]]).build(paint(SHOES, 0.45), shoe, 12, 28);
  }
  t.build(cloth, b, 30, 48);
  cyl(0.098, 0.115, 0.36, paint(p.skin, 0.62), [0, 1.42, -0.012], b, 24);
  // The shirt collar stands up around the neck and folds down in front.
  cyl(0.122, 0.128, 0.11, SHIRT, [0, 1.395, -0.01], b, 28);
  patch(t, [[1.355, -0.12, 0.12], [1.2, -0.105, 0.105], [0.78, -0.006, 0.006]], 0.004, SHIRT, b);
  const loose = c.looseTie ? 0.045 : 0, lean = c.looseTie ? 0.012 : 0;
  patch(t, [[1.375 - loose, -0.034 + lean, 0.034 + lean], [1.32 - loose, -0.022 + lean, 0.022 + lean]], 0.036, c.tie!, b);
  patch(t, [[1.32 - loose, -0.02 + lean, 0.02 + lean], [0.92, -0.046, 0.046], [0.78, -0.01, 0.01]], 0.013, c.tie!, b);
  for (const s of [-1, 1]) {
    // Collar points, then the lapel with its notch, then the pocket.
    patch(t, mirrored([[1.41, 0.05, 0.135], [1.33, 0.03, 0.15], [1.255, 0.085, 0.1]], s), 0.03, SHIRT, b);
    patch(t, mirrored([[1.36, 0.125, 0.19], [1.21, 0.098, 0.2], [1.175, 0.092, 0.16], [1.15, 0.087, 0.215], [1.0, 0.052, 0.17], [0.72, -0.012, 0.03]], s), 0.028, lapel, b);
    patch(t, mirrored([[0.47, 0.15, 0.27], [0.43, 0.15, 0.27]], s), 0.012, lapel, b);
  }
  patch(t, [[0.74, 0.001, 0.009], [0.45, 0.002, 0.012], [0.22, 0.02, 0.034]], 0.004, lapel, b);
  ball(0.022, GOLD, [-0.018, 0.7, t.front(0, 0.7) + 0.008], b, undefined, 12);
  return b;
}

// ---- Arms ----

type HandShape = "open" | "flat" | "relaxed" | "fist" | "point";
interface ArmPose {
  wrist: Vec; // for the arm on the +x side; the other one is mirrored
  elbow: Vec; // which way the elbow sticks out
  fingers: Vec; // where the hand points
  palm: Vec; // which way the palm faces
  hand: HandShape;
}
const DESK: ArmPose = { wrist: [0.36, 0.64, 0.5], elbow: [0.9, -0.3, -0.8], fingers: [-0.18, -0.22, 1], palm: [0, -1, -0.2], hand: "flat" };
const HANG: ArmPose = { wrist: [0.49, 0.29, 0.08], elbow: [0.35, 0, -1], fingers: [-0.02, -1, 0.14], palm: [-1, 0, 0], hand: "relaxed" };
const GESTURE: ArmPose = { wrist: [0.52, 0.86, 0.5], elbow: [0.5, -0.8, -0.5], fingers: [0.18, 0.22, 1], palm: [-0.35, 1, -0.1], hand: "open" };
const CLASP: ArmPose = { wrist: [0.27, 0.74, 0.35], elbow: [0.9, -0.5, -0.6], fingers: [-0.9, 0.12, 0.25], palm: [0, 0, -1], hand: "relaxed" };
const POINT: ArmPose = { wrist: [1.02, 1.3, 0.58], elbow: [0.2, -1, -0.2], fingers: [0.8, 0.12, 0.6], palm: [0, -1, 0], hand: "point" };

// The arm that points or gestures, and the other one.
const POSES: Partial<Record<Pose, [working: ArmPose, other: ArmPose]>> = {
  desk: [DESK, DESK],
  rest: [HANG, HANG],
  stand: [GESTURE, HANG],
  point: [POINT, DESK],
};
const UPPER = 0.49, FORE = 0.46;

export function humanArm(c: Character, pose: Pose, s: -1 | 1, pointsLeft: boolean): THREE.Group {
  const p = c.person!, [working, other] = POSES[pose] ?? POSES.desk!;
  const carries = s < 0 && c.prop === "folder" && pose === "stand";
  const a = carries ? CLASP : (pose === "point" && pointsLeft ? s < 0 : s > 0) ? working : other;
  const side = ([x, y, z]: Vec) => V(x * s, y, z);
  const S = V(s * (0.375 * p.shoulders - 0.035), 1.135, -0.01);
  // Work out the elbow from the lengths of the arm, so it's the same arm in every pose.
  const W = side(a.wrist), reach = W.clone().sub(S), far = Math.min(reach.length(), (UPPER + FORE) * 0.985);
  W.copy(S).addScaledVector(reach.normalize(), far);
  const along = (UPPER ** 2 - FORE ** 2 + far ** 2) / (2 * far);
  const out = side(a.elbow);
  out.addScaledVector(reach, -out.dot(reach)).normalize();
  const E = S.clone().addScaledVector(reach, along).addScaledVector(out, Math.sqrt(Math.max(0, UPPER ** 2 - along ** 2)));

  const g = new THREE.Group(), arm = new THREE.Group(), cloth = paint(c.jacket!, 0.8), skin = paint(p.skin, 0.62);
  arm.position.copy(S).negate();
  g.add(arm);
  if (p.rolledSleeves) {
    limb(S, E, W, [0.06, 0.082, 0.057], skin, arm);
    limb(S, E, W, [0.126, 0.108, 0.1], cloth, arm, 0.13, 0.62);
    const cuff = E.clone().lerp(W, 0.2), end = E.clone().lerp(W, 0.32);
    link(cuff, end, 0.117, SHIRT, arm, 18);
  } else {
    const end = E.clone().lerp(W, 0.94);
    limb(S, E, end, [0.126, 0.106, 0.088], cloth, arm);
    const cuff = new THREE.Group();
    cuff.position.copy(E).lerp(W, 0.965);
    cuff.quaternion.setFromUnitVectors(V(0, 1, 0), W.clone().sub(E).normalize());
    arm.add(cuff);
    cyl(0.074, 0.074, 0.06, SHIRT, [0, 0, 0], cuff, 20);
  }
  link(E.clone().lerp(W, 0.9), W, 0.055, skin, arm);
  hand(W, side(a.fingers), side(a.palm), s, a.hand, skin, arm);
  if (carries) {
    const f = new THREE.Group();
    f.position.set(-0.13, 0.8, 0.265);
    f.rotation.set(-0.06, 0, 0.1);
    arm.add(f);
    box(0.46, 0.6, 0.035, "#c9a25c", [0, 0, 0], f, 0.012);
    box(0.43, 0.58, 0.02, SHIRT, [0.02, 0.02, -0.02], f, 0.006);
  }
  const baked = bake(g);
  baked.position.copy(S);
  return baked;
}

// A palm, four fingers and a thumb. It starts at the wrist and reaches out along `fingers`.
function hand(wrist: THREE.Vector3, fingers: THREE.Vector3, palm: THREE.Vector3, s: -1 | 1, shape: HandShape, skin: Paint, parent: Group) {
  const h = new THREE.Group(), y = fingers.clone().normalize();
  const z = palm.clone().addScaledVector(y, -palm.dot(y)).normalize(), x = y.clone().cross(z);
  h.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  h.position.copy(wrist);
  parent.add(h);
  box(0.15, 0.165, 0.066, skin, [0, 0.085, 0], h, 0.032, 4);
  const curl = { open: 0.16, flat: 0.04, relaxed: 0.5, fist: 1.5, point: 1.55 }[shape];
  const thumb = -s; // the side the thumb is on
  for (let i = 0; i < 4; i++) {
    const bend = shape === "point" && i === 0 ? 0 : curl + i * 0.05, fan = shape === "open" ? (1.5 - i) * 0.07 : (1.5 - i) * 0.02;
    const L = [0.072, 0.08, 0.074, 0.058][i], r = 0.0215;
    const a = V(thumb * (0.056 - i * 0.0375), 0.15, 0);
    const b = a.clone().add(V(thumb * fan * L, Math.cos(bend) * L, Math.sin(bend) * L));
    const e = b.clone().add(V(thumb * fan * L, Math.cos(bend * 1.9) * L, Math.sin(bend * 1.9) * L));
    link(a, b, r, skin, h, 10);
    link(b, e, r * 0.95, skin, h, 10);
  }
  const t0 = V(thumb * 0.055, 0.045, 0.012), folded = shape === "fist" || shape === "point";
  const t1 = folded ? V(thumb * 0.075, 0.12, 0.05) : V(thumb * 0.115, 0.115, 0.03);
  const t2 = folded ? V(thumb * 0.015, 0.155, 0.085) : V(thumb * (shape === "open" ? 0.15 : 0.12), 0.18, 0.035);
  link(t0, t1, 0.028, skin, h, 10);
  link(t1, t2, 0.024, skin, h, 10);
}

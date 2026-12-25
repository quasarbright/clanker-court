import * as THREE from "three";
import type { Prop } from "../game/looks";
import { V, ball, box, cyl, link, mesh, paint, polygon, slab, tube, twoSided } from "./bake";
import type { Vec } from "./bake";
import { GOLD, GUNMETAL, STEEL } from "./wear";

// Things in a hand. Every one is built together with the fingers that hold it, so nothing floats
// next to a hand. There are three grips: `wrap` closes the fingers around a bar, `clamp` holds the
// edge of something flat between the fingers and the thumb, and a tray lies on the open hand.
// People's hands are in human.ts. They carry the same briefcase and folder.

const INK = "#2b2b33";
const WHITE = paint("#fbf8f0", 0.85);
const TAU = Math.PI * 2;
const FINGER = 0.04;
const PALM = 0.105; // from the middle of a robot's round hand to where a bar touches it

type Group = THREE.Object3D;
type Paint = ReturnType<typeof paint>;

function at(parent: Group, position: Vec, turn: Vec): THREE.Group {
  const o = new THREE.Group();
  o.position.set(...position);
  o.rotation.set(...turn);
  parent.add(o);
  return o;
}

// A robot's fingers and thumb closed around a bar of radius `r`. In `g` the bar runs up the y axis
// and the hand is behind it. The fingers come around from the side `s` and the thumb from the other.
function wrap(g: Group, r: number, skin: Paint, s: number, tight = 1) {
  const R = r + FINGER * 0.9;
  const curl = (y: number, side: number, from: number, to: number, drop: number) => {
    const pts = Array.from({ length: 9 }, (_, i): Vec => {
      const k = i / 8, a = ((from + (to - from) * k) * Math.PI) / 180;
      return [side * Math.sin(a) * R, y + drop * k, -Math.cos(a) * R];
    });
    tube(pts, FINGER, skin, g, 18);
    for (const p of [pts[0], pts[8]]) ball(FINGER, skin, p, g, undefined, 10);
  };
  for (const y of [-0.095, -0.015, 0.065]) curl(y * tight, s, 25, 265, 0);
  curl(0.1 * tight, -s, 25, 165, 0.03 * tight);
}

// A robot's fingers and thumb holding the edge of something flat, `thick` thick. In `g` the edge is
// at y = 0 and the hand below it, with the thumb in front (or the fingers, if `fingersInFront`).
function clamp(g: Group, thick: number, skin: Paint, s: number, fingersInFront = false, thumbAt = 0) {
  const f = fingersInFront ? 1 : -1, z = thick / 2 + FINGER * 0.75;
  const bend = (x: number, side: number, up: number, lean = 0) => {
    tube([[x * 0.8, -0.08, side * z * 0.7], [x, 0.0, side * (z + 0.012)], [x + lean / 2, up / 2, side * (z + 0.004)], [x + lean, up, side * z]], FINGER, skin, g, 14);
    ball(FINGER, skin, [x + lean, up, side * z], g, undefined, 10);
  };
  for (const x of [-0.085, 0, 0.085]) bend(x, f, 0.13 - Math.abs(x) * 0.25);
  bend(-s * 0.05 + thumbAt, -f, 0.1, s * 0.06);
}

const BARS: Partial<Record<Prop, number>> = { mop: 0.032, cane: 0.035, wrench: 0.045, paintbrush: 0.032, ladle: 0.028, magnifier: 0.04, flower: 0.02, testTube: 0.075 };

// What a lawyer carries. The briefcase hangs from the middle of its handle and the folder from the
// middle of its top edge.
export function addCarried(what: "briefcase" | "folder", g: Group) {
  if (what === "folder") {
    box(0.46, 0.58, 0.035, "#c9a25c", [0, -0.29, 0], g, 0.012);
    box(0.43, 0.55, 0.02, "#fbf8f0", [0.025, -0.285, -0.014], g, 0.006);
    return;
  }
  box(0.58, 0.4, 0.19, "#6e3f22", [0, -0.33, 0], g, 0.05);
  box(0.6, 0.04, 0.21, GOLD, [0, -0.25, 0], g, 0.01);
  tube([[-0.155, -0.15, 0], [-0.152, -0.05, 0], [-0.12, -0.004, 0], [0, 0, 0], [0.12, -0.004, 0], [0.152, -0.05, 0], [0.155, -0.15, 0]], 0.021, "#3b2314", g, 40);
}

// The same two in a robot's lowered hand.
export function addCarriedByRobot(what: "briefcase" | "folder", hand: Vec, skin: Paint, s: number, g: Group) {
  const [x, y, z] = hand;
  if (what === "folder") {
    const f = at(g, [x, y - 0.07, z], [0, 0, 0]);
    addCarried(what, f);
    clamp(at(f, [0, 0, 0], [0, 0, Math.PI]), 0.035, skin, s, true);
  } else {
    const b = at(g, [x, y - PALM - 0.021, z], [0, 0, 0]);
    addCarried(what, b);
    // Around a bar that runs sideways, with the hand above it.
    const o = at(b, [0, 0, 0], [0, 0, 0]);
    o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 0, 1), V(-1, 0, 0), V(0, -1, 0)));
    wrap(o, 0.021, skin, 1, 0.82);
  }
}

// Things held up in a robot's hand at `hand`. `foot` is how low something that stands on the ground reaches.
export function addHeldProp(prop: Prop | "gavel", hand: Vec, skin: Paint, s: number, foot: number, g: Group) {
  const wood = paint("#8a5428"), [x, y] = hand;
  let z = hand[2];
  const bar = prop === "gavel" ? undefined : BARS[prop];
  if (bar) {
    z += PALM + bar;
    wrap(at(g, [x, y, z], [0, 0, 0]), bar, skin, s);
  }
  if (prop === "keys") z += PALM + 0.02;
  // Something flat, standing in the hand: a frame around its middle, `half` its height above the hand.
  const board = (half: number, turn: Vec, thick = 0.06, thumbAt = 0) => {
    const b = at(g, [x, y + 0.06, z + 0.02], turn);
    clamp(b, thick, skin, s, false, -s * thumbAt);
    return at(b, [0, half - 0.03, 0], [0, 0, 0]);
  };
  switch (prop) {
    case "mop": {
      // It rests on the rail of the witness stand.
      link(V(x, foot, z), V(x, y + 0.72, z), 0.032, paint("#d9b27a"), g);
      box(0.26, 0.09, 0.1, "#a5323a", [x, y + 0.74, z], g, 0.03);
      // The strings flop over the clamp on both sides.
      const yarn = paint("#efe8d8", 0.95);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU, c = Math.cos(a), q = Math.sin(a), low = 0.28 + 0.07 * (i % 3);
        tube([[x + c * 0.03, y + 0.84, z + q * 0.03], [x + c * 0.15, y + 0.88, z + q * 0.1], [x + c * 0.22, y + 0.76, z + q * 0.15], [x + c * 0.21, y + 0.84 - low, z + q * 0.15]], 0.045, yarn, g, 8);
      }
      ball(0.13, yarn, [x, y + 0.86, z], g, [1.2, 0.5, 0.9]);
      break;
    }
    case "ladle":
      link(V(x, y - 0.15, z), V(x, y + 0.6, z), 0.028, STEEL, g);
      mesh(new THREE.SphereGeometry(0.14, 24, 12, 0, TAU, Math.PI / 2, Math.PI / 2), twoSided(STEEL), [x, y + 0.68, z + 0.12], g);
      break;
    case "wrench": {
      const o = slab(polygon([
        [-0.05, -0.2], [0.05, -0.2], [0.055, 0.42], [0.15, 0.5], [0.17, 0.66], [0.1, 0.78], [0.06, 0.74], [0.065, 0.6],
        [0, 0.55], [-0.065, 0.6], [-0.06, 0.74], [-0.1, 0.78], [-0.17, 0.66], [-0.15, 0.5], [-0.055, 0.42],
      ]), 0.05, STEEL, [x, y, z - 0.03], g, 0.015);
      o.rotation.z = -0.16;
      break;
    }
    case "book": {
      const b = board(0.3, [-0.1, -0.35, 0.05]);
      box(0.42, 0.56, 0.13, "#3f5f8f", [0, 0, 0], b, 0.02);
      box(0.4, 0.52, 0.1, WHITE, [0.025, 0, 0], b, 0.01);
      box(0.26, 0.06, 0.01, GOLD, [-0.01, 0.12, 0.068], b, 0.004);
      break;
    }
    case "clipboard": {
      const b = board(0.3, [-0.12, -0.3, 0.05]);
      box(0.44, 0.6, 0.04, wood, [0, 0, 0], b, 0.02);
      box(0.37, 0.48, 0.02, WHITE, [0, -0.03, 0.025], b, 0.005);
      box(0.18, 0.08, 0.05, STEEL, [0, 0.27, 0.03], b, 0.02);
      for (let i = 0; i < 4; i++) box(0.26, 0.02, 0.01, GUNMETAL, [0, 0.12 - i * 0.09, 0.037], b, 0.003);
      break;
    }
    case "camera": {
      const b = board(0.17, [0, -0.3, 0], 0.18, 0.13);
      box(0.46, 0.3, 0.18, INK, [0, 0, 0], b, 0.04);
      box(0.16, 0.08, 0.14, GUNMETAL, [0, 0.18, 0], b, 0.02);
      cyl(0.115, 0.115, 0.14, STEEL, [0, 0, 0.14], b).rotation.x = Math.PI / 2;
      cyl(0.085, 0.085, 0.15, paint("#141a26", 0.1), [0, 0, 0.142], b).rotation.x = Math.PI / 2;
      ball(0.03, "#d5635a", [0.16, 0.1, 0.09], b);
      break;
    }
    case "paintbrush":
      link(V(x, y - 0.2, z), V(x, y + 0.34, z), 0.032, wood, g);
      cyl(0.075, 0.045, 0.16, STEEL, [x, y + 0.42, z], g);
      ball(0.1, paint("#3b7fc4", 0.5), [x, y + 0.6, z], g, [0.95, 1.5, 0.8]);
      break;
    case "cane":
      link(V(x, foot, z), V(x, y + 0.3, z), 0.035, wood, g);
      ball(0.09, GOLD, [x, y + 0.36, z], g);
      break;
    case "flower":
      link(V(x, y - 0.1, z), V(x, y + 0.44, z), 0.02, "#5d8f46", g);
      ball(0.09, "#5d8f46", [x + 0.09, y + 0.26, z], g, [1, 0.35, 0.5]).rotation.z = 0.5;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU;
        ball(0.085, "#f4f0e4", [x + Math.cos(a) * 0.12, y + 0.54 + Math.sin(a) * 0.12, z + 0.02], g, [1, 1, 0.45]);
      }
      ball(0.075, "#e3a72f", [x, y + 0.54, z + 0.04], g, [1, 1, 0.6]);
      break;
    case "magnifier": {
      link(V(x, y - 0.12, z), V(x, y + 0.28, z), 0.04, wood, g);
      mesh(new THREE.TorusGeometry(0.19, 0.03, 8, 32), GOLD, [x, y + 0.5, z], g);
      cyl(0.18, 0.18, 0.02, paint("#cfe3ea", 0.08, 0.1), [x, y + 0.5, z], g).rotation.x = Math.PI / 2;
      break;
    }
    case "newspaper": {
      const b = board(0.3, [-0.1, -0.3, 0.06]);
      box(0.46, 0.6, 0.06, paint("#e9e4d6", 0.95), [0, 0, 0], b, 0.02);
      box(0.36, 0.09, 0.01, INK, [0, 0.2, 0.033], b, 0.003);
      box(0.17, 0.2, 0.01, GUNMETAL, [-0.095, 0.02, 0.033], b, 0.003);
      for (let i = 0; i < 4; i++) box(0.15, 0.018, 0.01, GUNMETAL, [0.1, 0.1 - i * 0.055, 0.033], b, 0.002);
      for (let i = 0; i < 3; i++) box(0.36, 0.018, 0.01, GUNMETAL, [0, -0.14 - i * 0.055, 0.033], b, 0.002);
      break;
    }
    case "tray":
      // It lies on the open hand, with the fingers spread underneath.
      for (const a of [-0.5, 0, 0.5]) link(V(x, y + 0.06, z), V(x + Math.sin(a) * 0.23, y + 0.088, z + Math.cos(a) * 0.23), FINGER, skin, g);
      link(V(x - s * 0.05, y + 0.05, z), V(x - s * 0.2, y + 0.088, z + 0.02), FINGER, skin, g);
      cyl(0.34, 0.3, 0.04, STEEL, [x, y + 0.14, z], g, 28);
      for (const [dx, dz] of [[-0.12, 0.05], [0.13, -0.03]]) {
        cyl(0.075, 0.055, 0.2, paint("#bfe0ea", 0.1), [x + dx, y + 0.26, z + dz], g, 16);
        cyl(0.066, 0.056, 0.12, "#d9793a", [x + dx, y + 0.24, z + dz + 0.012], g, 16);
      }
      break;
    case "testTube":
      cyl(0.07, 0.07, 0.56, paint("#d8ecf0", 0.08), [x, y + 0.12, z], g);
      ball(0.07, "#6cc06a", [x, y - 0.16, z], g);
      cyl(0.075, 0.075, 0.36, paint("#6cc06a", 0.2), [x, y + 0.02, z], g);
      cyl(0.09, 0.09, 0.05, STEEL, [x, y + 0.41, z], g);
      break;
    case "keys": {
      // The ring hangs from the closed fingers.
      const ring = y - 0.12;
      wrap(at(g, [x, y, z], [0, 0, -Math.PI / 2]), 0.022, skin, -1);
      mesh(new THREE.TorusGeometry(0.12, 0.02, 8, 28), STEEL, [x, ring, z], g);
      for (const [i, p] of [GOLD, STEEL, GOLD].entries()) {
        const a = Math.PI - 0.45 + i * 0.45;
        const k = new THREE.Group();
        k.position.set(x + Math.sin(a) * 0.12, ring + Math.cos(a) * 0.12, z + (i - 1) * 0.02);
        k.rotation.z = -a;
        g.add(k);
        cyl(0.075, 0.075, 0.03, p, [0, 0.06, 0], k, 16).rotation.x = Math.PI / 2;
        box(0.045, 0.24, 0.03, p, [0, 0.22, 0], k, 0.008);
        box(0.07, 0.035, 0.03, p, [0.045, 0.3, 0], k, 0.006);
      }
      break;
    }
    case "gavel": {
      const k = at(g, hand, [0.45, 0, -0.05]);
      const h = at(k, [0, 0, PALM + 0.04], [0, 0, 0]);
      wrap(h, 0.04, skin, s);
      cyl(0.035, 0.042, 0.8, wood, [0, 0.2, 0], h);
      cyl(0.13, 0.13, 0.42, wood, [0, 0.62, 0], h).rotation.x = Math.PI / 2;
      for (const e of [-1, 1]) cyl(0.145, 0.145, 0.07, GOLD, [0, 0.62, e * 0.13], h).rotation.x = Math.PI / 2;
      break;
    }
  }
}


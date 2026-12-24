import * as THREE from "three";
import type { Extra, Hat, Prop } from "../game/looks";
import { V, ball, box, cyl, link, mesh, paint, roundRect, slab, tube, twoSided } from "./bake";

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

const dome = (r: number, p: ReturnType<typeof paint>, y: number, H: Group, sx = 1, sy = 1, sz = 1) => {
  const o = mesh(new THREE.SphereGeometry(r, 28, 12, 0, TAU, 0, Math.PI / 2), p, [0, y, 0], H);
  o.scale.set(sx, sy, sz);
  return o;
};

export function addHat(hat: Hat, { w, h, d }: Size, H: Group) {
  const top = h / 2 - 0.04;
  const r = Math.min(w, d * 1.2) * 0.44;
  switch (hat) {
    case "scarf": {
      const y = paint("#e9b93d", 0.85);
      const wrap = mesh(new THREE.SphereGeometry(0.6, 32, 16, 0, TAU, 0, Math.PI * 0.42), y, [0, h / 2 - 0.44, -0.02], H);
      wrap.scale.set(0.95 * w, 0.92, 0.7 * (d / 0.86));
      const band = mesh(new THREE.TorusGeometry(0.545, 0.06, 10, 40), y, [0, h / 2 - 0.29, -0.09], H);
      band.rotation.x = Math.PI / 2 - 0.35;
      band.scale.set(0.96 * w, 0.84, 1);
      for (const s of [-1, 1]) ball(0.13, y, [0.1 + s * 0.12, h / 2 + 0.07, 0.1], H, [1, 0.6, 0.6]).rotation.z = s * 0.5;
      ball(0.075, y, [0.1, h / 2 + 0.05, 0.12], H);
      break;
    }
    case "chefHat":
      cyl(r * 1.0, r * 0.95, 0.32, WHITE, [0, top + 0.14, 0], H);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU;
        ball(r * 0.6, WHITE, [Math.cos(a) * r * 0.66, top + 0.42, Math.sin(a) * r * 0.58], H);
      }
      ball(r * 0.76, WHITE, [0, top + 0.52, 0], H);
      break;
    case "headMirror": {
      const band = mesh(new THREE.TorusGeometry(0.5, 0.045, 8, 40), paint("#3a3a44"), [0, h * 0.4, 0], H);
      band.rotation.x = Math.PI / 2;
      band.scale.set(w + 0.02, d + 0.1, 1);
      const z = d / 2 + 0.1;
      cyl(0.17, 0.17, 0.04, paint("#e9eef0", 0.15, 0.8), [0, h * 0.44, z], H).rotation.x = Math.PI / 2;
      cyl(0.05, 0.05, 0.05, INK, [0, h * 0.44, z + 0.005], H).rotation.x = Math.PI / 2;
      break;
    }
    case "hardHat": {
      const p = paint("#f08a2c", 0.45);
      dome(r * 1.12, p, top - 0.02, H, 1, 0.95, 1);
      cyl(r * 1.2, r * 1.24, 0.06, p, [0, top, 0], H);
      box(r * 1.5, 0.05, 0.3, p, [0, top - 0.01, r * 1.18], H, 0.025);
      box(0.12, 0.1, r * 1.9, p, [0, top + r * 0.98, 0], H, 0.05);
      break;
    }
    case "policeCap": {
      const p = paint("#24344f", 0.8);
      cyl(r * 0.98, r * 0.94, 0.17, paint("#17202f", 0.7), [0, top + 0.07, 0], H);
      cyl(r * 1.3, r * 1.02, 0.18, p, [0, top + 0.24, 0], H).rotation.x = 0.1;
      const brim = cyl(r * 1.02, r * 1.02, 0.04, paint("#14141a", 0.3), [0, top + 0.02, r * 0.35], H);
      brim.rotation.x = 0.18;
      cyl(0.09, 0.09, 0.04, GOLD, [0, top + 0.24, r * 1.16], H).rotation.x = Math.PI / 2 - 0.25;
      break;
    }
    case "beret": {
      const p = paint("#8e2f4f", 0.9);
      const b = ball(r * 1.25, p, [0.09, top + 0.1, 0], H, [1, 0.36, 1]);
      b.rotation.z = -0.16;
      cyl(0.02, 0.025, 0.12, p, [0.13, top + 0.56 * r + 0.13, 0], H);
      break;
    }
    case "topHat": {
      const p = paint(INK, 0.6);
      cyl(r * 1.3, r * 1.3, 0.05, p, [0, top + 0.03, 0], H);
      cyl(r * 0.86, r * 0.8, 0.56, p, [0, top + 0.32, 0], H);
      cyl(r * 0.83, r * 0.83, 0.12, paint("#7f2129", 0.7), [0, top + 0.12, 0], H);
      break;
    }
    case "flatCap": {
      const p = paint("#8a7a5c", 0.95);
      ball(r * 1.16, p, [0, top + 0.06, -0.02], H, [1, 0.42, 1.02]).rotation.x = 0.12;
      ball(r * 0.95, paint("#766749", 0.95), [0, top + 0.0, r * 0.72], H, [1, 0.12, 0.6]);
      break;
    }
    case "cowboyHat": {
      const p = paint("#a87443", 0.85);
      const brim = cyl(r * 1.65, r * 1.65, 0.05, p, [0, top + 0.05, 0], H, 32);
      brim.scale.z = 0.8;
      cyl(r * 0.68, r * 0.88, 0.42, p, [0, top + 0.26, 0], H);
      for (const s of [-1, 1]) ball(r * 0.36, p, [s * r * 0.32, top + 0.47, 0], H, [1, 0.6, 1.5]);
      cyl(r * 0.9, r * 0.92, 0.08, paint("#5a3a20"), [0, top + 0.12, 0], H);
      break;
    }
    case "sunHat": {
      const p = paint("#e6cf94", 0.95);
      cyl(r * 1.75, r * 1.85, 0.05, p, [0, top + 0.03, 0], H, 32);
      dome(r * 0.98, p, top + 0.04, H, 1, 0.85, 1);
      cyl(r * 1.0, r * 1.02, 0.1, paint("#d98aa6", 0.8), [0, top + 0.1, 0], H);
      break;
    }
    case "beanie": {
      const p = paint("#3f7d6d", 0.95);
      dome(r * 1.14, p, top - 0.02, H, 1, 1.05, 1);
      const cuff = mesh(new THREE.TorusGeometry(r * 1.12, 0.07, 8, 32), paint("#e8e0cc", 0.95), [0, top + 0.01, 0], H);
      cuff.rotation.x = Math.PI / 2;
      ball(0.12, paint("#e8e0cc", 0.95), [0, top + r * 1.22, 0], H);
      break;
    }
    case "bow": {
      const p = paint("#d9557a", 0.8);
      for (const s of [-1, 1]) {
        const o = mesh(new THREE.ConeGeometry(0.17, 0.32, 18), p, [w * 0.24 + s * 0.17, top + 0.15, 0.08], H);
        o.rotation.z = s * (Math.PI / 2);
        o.scale.z = 0.6;
      }
      ball(0.08, p, [w * 0.24, top + 0.15, 0.08], H);
      break;
    }
    case "graduationCap": {
      const p = paint(INK, 0.8);
      cyl(r * 0.95, r * 0.95, 0.16, p, [0, top + 0.05, 0], H);
      box(r * 2.5, 0.05, r * 2.5, p, [0, top + 0.16, 0], H, 0.02).rotation.y = Math.PI / 4;
      link(V(0, top + 0.2, 0), V(r * 1.15, top + 0.2, 0.35), 0.015, GOLD, H);
      link(V(r * 1.15, top + 0.2, 0.35), V(r * 1.2, top - 0.05, 0.37), 0.02, GOLD, H);
      ball(0.05, GOLD, [r * 1.2, top - 0.08, 0.37], H, [1, 1.5, 1]);
      break;
    }
    case "headphones": {
      const p = paint("#26262e", 0.45);
      const band = mesh(new THREE.TorusGeometry(0.5, 0.05, 8, 28, Math.PI), p, [0, 0.02, 0], H);
      band.scale.set(w + 0.2, h + 0.16, 1.4);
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

// Things held up in the hand at (x, y, z).
export function addHeldProp(prop: Prop | "gavel" | "folder", x: number, y: number, z: number, g: Group) {
  const wood = paint("#8a5428");
  switch (prop) {
    case "mop":
      link(V(x, -1, z), V(x, 1.75, z), 0.032, paint("#d9b27a"), g);
      cyl(0.05, 0.05, 0.2, "#a5323a", [x, 1.8, z], g);
      break;
    case "ladle":
      link(V(x, y - 0.15, z), V(x, y + 0.6, z), 0.028, STEEL, g);
      mesh(new THREE.SphereGeometry(0.14, 24, 12, 0, TAU, Math.PI / 2, Math.PI / 2), twoSided(STEEL), [x, y + 0.68, z + 0.12], g);
      break;
    case "wrench":
      link(V(x, y - 0.15, z), V(x, y + 0.5, z), 0.045, STEEL, g);
      for (const s of [-1, 1]) link(V(x, y + 0.5, z), V(x + s * 0.12, y + 0.62, z), 0.05, STEEL, g);
      for (const s of [-1, 1]) link(V(x + s * 0.12, y + 0.62, z), V(x + s * 0.09, y + 0.76, z), 0.05, STEEL, g);
      break;
    case "book": {
      const b = new THREE.Group();
      b.position.set(x, y + 0.24, z + 0.1);
      b.rotation.set(-0.1, -0.35, 0.05);
      g.add(b);
      box(0.42, 0.56, 0.13, "#3f5f8f", [0, 0, 0], b, 0.02);
      box(0.4, 0.52, 0.1, WHITE, [0.025, 0, 0], b, 0.01);
      box(0.26, 0.06, 0.01, GOLD, [-0.01, 0.12, 0.068], b, 0.004);
      break;
    }
    case "clipboard": {
      const b = new THREE.Group();
      b.position.set(x, y + 0.24, z + 0.1);
      b.rotation.set(-0.12, -0.3, 0.05);
      g.add(b);
      box(0.44, 0.6, 0.04, wood, [0, 0, 0], b, 0.02);
      box(0.37, 0.48, 0.02, WHITE, [0, -0.03, 0.025], b, 0.005);
      box(0.18, 0.08, 0.05, STEEL, [0, 0.27, 0.03], b, 0.02);
      for (let i = 0; i < 4; i++) box(0.26, 0.02, 0.01, GUNMETAL, [0, 0.12 - i * 0.09, 0.037], b, 0.003);
      break;
    }
    case "camera": {
      const b = new THREE.Group();
      b.position.set(x, y + 0.24, z + 0.08);
      b.rotation.y = -0.3;
      g.add(b);
      box(0.46, 0.3, 0.18, INK, [0, 0, 0], b, 0.04);
      box(0.16, 0.08, 0.14, GUNMETAL, [0, 0.18, 0], b, 0.02);
      cyl(0.115, 0.115, 0.14, STEEL, [0, 0, 0.14], b).rotation.x = Math.PI / 2;
      cyl(0.085, 0.085, 0.15, paint("#141a26", 0.1), [0, 0, 0.142], b).rotation.x = Math.PI / 2;
      ball(0.03, "#d5635a", [0.16, 0.1, 0.09], b);
      break;
    }
    case "paintbrush":
      link(V(x, y - 0.15, z), V(x, y + 0.42, z), 0.03, wood, g);
      cyl(0.055, 0.045, 0.14, STEEL, [x, y + 0.48, z], g);
      mesh(new THREE.ConeGeometry(0.075, 0.24, 16), paint("#3b7fc4", 0.5), [x, y + 0.66, z], g);
      break;
    case "cane":
      link(V(x, -1, z), V(x, y + 0.3, z), 0.035, wood, g);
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
      const b = new THREE.Group();
      b.position.set(x, y + 0.24, z + 0.1);
      b.rotation.set(-0.1, -0.3, 0.06);
      g.add(b);
      box(0.46, 0.6, 0.06, paint("#e9e4d6", 0.95), [0, 0, 0], b, 0.02);
      box(0.36, 0.09, 0.01, INK, [0, 0.2, 0.033], b, 0.003);
      box(0.17, 0.2, 0.01, GUNMETAL, [-0.095, 0.02, 0.033], b, 0.003);
      for (let i = 0; i < 4; i++) box(0.15, 0.018, 0.01, GUNMETAL, [0.1, 0.1 - i * 0.055, 0.033], b, 0.002);
      for (let i = 0; i < 3; i++) box(0.36, 0.018, 0.01, GUNMETAL, [0, -0.14 - i * 0.055, 0.033], b, 0.002);
      break;
    }
    case "tray":
      cyl(0.34, 0.3, 0.04, STEEL, [x, y + 0.17, z], g, 28);
      for (const [dx, dz] of [[-0.12, 0.05], [0.13, -0.03]]) {
        cyl(0.075, 0.055, 0.2, paint("#bfe0ea", 0.1), [x + dx, y + 0.29, z + dz], g, 16);
        cyl(0.066, 0.056, 0.12, "#d9793a", [x + dx, y + 0.27, z + dz + 0.012], g, 16);
      }
      break;
    case "testTube":
      cyl(0.085, 0.085, 0.44, paint("#d8ecf0", 0.08), [x, y + 0.3, z], g);
      ball(0.085, "#6cc06a", [x, y + 0.08, z], g);
      cyl(0.09, 0.09, 0.24, paint("#6cc06a", 0.2), [x, y + 0.2, z], g);
      cyl(0.105, 0.105, 0.05, STEEL, [x, y + 0.53, z], g);
      break;
    case "keys": {
      // They hang from the hand.
      mesh(new THREE.TorusGeometry(0.14, 0.022, 8, 28), STEEL, [x, y - 0.12, z + 0.16], g);
      for (const [i, p] of [GOLD, STEEL, GOLD].entries()) {
        const a = Math.PI - 0.45 + i * 0.45;
        const k = new THREE.Group();
        k.position.set(x + Math.sin(a) * 0.14, y - 0.12 + Math.cos(a) * 0.14, z + 0.16 + i * 0.02);
        k.rotation.z = -a;
        g.add(k);
        cyl(0.075, 0.075, 0.03, p, [0, 0.06, 0], k, 16).rotation.x = Math.PI / 2;
        box(0.045, 0.24, 0.03, p, [0, 0.22, 0], k, 0.008);
        box(0.07, 0.035, 0.03, p, [0.045, 0.3, 0], k, 0.006);
      }
      break;
    }
    case "folder": {
      const o = box(0.5, 0.62, 0.07, "#c9a25c", [x - 0.1, y + 0.24, z + 0.2], g, 0.02);
      o.rotation.set(-0.2, 0.1, 0.1);
      const q = box(0.45, 0.56, 0.05, "#fbf8f0", [x - 0.07, y + 0.28, z + 0.16], g, 0.01);
      q.rotation.copy(o.rotation);
      break;
    }
    case "gavel": {
      const k = new THREE.Group();
      k.position.set(x, y, z);
      k.rotation.set(0.45, 0, -0.05);
      g.add(k);
      cyl(0.035, 0.045, 0.7, wood, [0, 0.25, 0], k);
      cyl(0.13, 0.13, 0.42, wood, [0, 0.62, 0], k).rotation.x = Math.PI / 2;
      for (const s of [-1, 1]) cyl(0.145, 0.145, 0.07, GOLD, [0, 0.62, s * 0.13], k).rotation.x = Math.PI / 2;
      break;
    }
  }
}


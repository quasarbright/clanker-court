import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Character, Face, FaceName, Pose, Tweak } from "./characters";
import { FACES, HEADS, carriedIn, randomTweak } from "./characters";
import { V, bake, ball, box, cyl, dispose, link, mesh, paint, polygon, roundRect, slab, tube } from "./bake";
import type { Vec } from "./bake";
import { HEAD_Y, HUMAN_SCALE, humanArm, humanBody, humanBrowAt, humanBrows, humanEyeY, humanEyes, humanHead, humanMouth, humanMouthAt } from "./human";
import { GOLD, GUNMETAL, PLATE, addExtra, addHat, addPlate, addSkull, addWornProp, isWorn } from "./wear";
import { addCarriedByRobot, addHeldProp } from "./hold";

const DARK = "#22222a";
const INK = "#17171d";
const LEG = 0.62;

// left elbow, left hand, right elbow, right hand
const POSES: Record<Pose, [Vec, Vec, Vec, Vec]> = {
  rest: [[-0.66, 0.5, 0.12], [-0.42, 0.32, 0.5], [0.66, 0.5, 0.12], [0.42, 0.32, 0.5]],
  point: [[-0.72, 0.5, 0.14], [-0.42, 0.55, 0.66], [0.86, 1.0, 0.35], [1.2, 1.17, 0.8]],
  rail: [[-0.68, 0.52, 0.2], [-0.4, 0.5, 0.62], [0.68, 0.52, 0.2], [0.4, 0.5, 0.62]],
  gavel: [[-0.8, 0.55, 0.35], [-0.45, 0.62, 0.75], [0.85, 0.75, 0.2], [0.75, 1.12, 0.42]],
  stand: [[-0.72, 0.5, 0.0], [-0.7, 0.2, 0.2], [0.74, 0.52, 0.16], [0.62, 0.62, 0.58]],
  hang: [[-0.67, 0.5, -0.02], [-0.69, 0.16, 0.12], [0.67, 0.5, -0.02], [0.69, 0.16, 0.12]],
  desk: [[-0.74, 0.5, 0.2], [-0.4, 0.52, 0.72], [0.74, 0.5, 0.2], [0.4, 0.52, 0.72]],
  hold: [[-0.68, 0.52, 0.2], [-0.4, 0.5, 0.62], [0.8, 0.52, -0.05], [0.76, 0.88, 0.16]],
};

export interface RobotOptions {
  legs?: boolean;
  seated?: boolean; // knees bent, on a chair as high as the shins
  arms?: boolean;
  pointsLeft?: boolean; // which arm points
  outdoors?: boolean; // standing on the ground, so a mop or a cane reaches down to it instead of to the rail of the stand
}

export class Robot {
  readonly root = new THREE.Group();
  private c: Character;
  private opts: RobotOptions;
  private body = new THREE.Group();
  private head = new THREE.Group();
  private face = new THREE.Group();
  private eyes = new THREE.Group();
  private faceParts = new Map<string, THREE.Object3D>();
  private arms = new Map<Pose, { left: THREE.Group; right: THREE.Group }>();
  private size: { w: number; h: number; d: number };
  private faceName: FaceName = "neutral";
  private tweak: Tweak = randomTweak("neutral");
  private poseName: Pose | null = null;
  private gaze = 0;

  constructor(c: Character, opts: RobotOptions = {}) {
    this.c = c;
    this.opts = { legs: true, arms: true, ...opts };
    const [w, h, d] = HEADS[c.head];
    this.size = { w, h, d };
    this.body.position.y = this.opts.legs ? LEG : 0;
    if (c.person) {
      this.body.scale.setScalar(HUMAN_SCALE);
      this.body.position.y *= HUMAN_SCALE;
    }
    this.root.add(this.body);
    this.body.add(bake(this.buildBody()));
    this.head.position.set(0, c.person ? HEAD_Y : 1.2 + h / 2, 0);
    this.body.add(this.head);
    this.head.add(bake(this.buildHead()), this.face);
    if (!c.person) this.face.position.z = d / 2 + 0.055;
    this.face.add(this.eyes);
    this.showFace(FACES.neutral);
    if (this.opts.arms) this.setPose("rest");
  }

  // ---- What the stage changes while the trial plays ----

  setFace(name: FaceName) {
    if (name === this.faceName) return;
    this.faceName = name;
    this.tweak = randomTweak(name);
    this.showFace(FACES[name]);
  }
  // How far the head tips for the face it's wearing, and how far it's tipped right now.
  get leaning() {
    return ((FACES[this.faceName] as Face).lean ?? 0) * this.tweak.flip;
  }
  get lean() {
    return this.head.rotation.z;
  }
  set lean(z: number) {
    this.head.rotation.z = z;
  }
  get expression() {
    return this.faceName;
  }
  private get eyesOpen() {
    return this.tweak.eyes[1] * (1 - ((FACES[this.faceName] as Face).narrow ?? 0));
  }
  // Open and close the mouth while the words are coming out.
  setTalking(open: boolean) {
    const f: Face = FACES[this.faceName];
    if (f.closed) this.showFace(open ? f : { ...f, mouth: f.closed });
  }
  get talks() {
    return "closed" in FACES[this.faceName];
  }
  setBlink(shut: boolean) {
    this.eyes.scale.y = shut ? 0.08 : this.eyesOpen;
  }
  turnHead(yaw: number, tilt = 0) {
    this.head.rotation.set(tilt, yaw, this.head.rotation.z);
  }
  // Shift the eyes sideways on the face plate, to look at someone the head isn't quite turned to.
  look(x: number) {
    if (x === this.gaze) return;
    this.gaze = x;
    this.showFace(FACES[this.faceName]);
  }
  // How high the hat or antenna reaches, in the room.
  get top() {
    this.root.updateWorldMatrix(true, true);
    return new THREE.Box3().setFromObject(this.head).max.y;
  }
  get yaw() {
    return this.head.rotation.y;
  }
  setPose(name: Pose): boolean {
    if (this.poseName === name) return false;
    this.poseName = name;
    if (!this.arms.has(name)) {
      const pair = this.buildArms(name);
      this.arms.set(name, pair);
      this.body.add(pair.left, pair.right);
    }
    for (const [k, p] of this.arms) p.left.visible = p.right.visible = k === name;
    this.swing(0);
    return true;
  }
  // Turn the working arm at the shoulder: 0 is in place, 1 is fully lowered.
  swing(t: number) {
    const p = this.poseName && this.arms.get(this.poseName);
    if (!p) return;
    const arm = this.poseName === "point" && this.opts.pointsLeft ? p.left : p.right;
    arm.rotation.x = t * (this.poseName === "gavel" ? 0.75 : 0.9);
  }
  // Keep shadows off the face, such as a hat's: a dark face would make one witness look guilty.
  lightHead() {
    this.head.traverse((o) => { o.receiveShadow = false; });
  }
  dispose() {
    dispose(this.root);
    this.root.removeFromParent();
  }

  // ---- Building ----

  private showFace(f: Face) {
    const { w, h } = this.size;
    const wanted = [`eyes${f.eye}`, `mouth-${f.mouth}`, ...(f.brow || this.c.person ? ["L", "R"].map((s) => `brow${s}${f.brow ?? ""}/${f.eye}`) : [])];
    for (const key of wanted) {
      if (this.faceParts.has(key)) continue;
      const g = new THREE.Group();
      const person = this.c.person, side = key.startsWith("browL") ? -1 : 1;
      if (person) {
        if (key.startsWith("eyes")) humanEyes(g, person, f.eye);
        else if (key.startsWith("mouth")) humanMouth(g, person, f.mouth);
        else humanBrows(g, person, f, side);
      } else if (key.startsWith("eyes")) buildEyes(g, w, f.eye);
      else if (key.startsWith("mouth")) buildMouth(g, h, f.mouth);
      else buildBrows(g, w, h, f, side);
      const part = bake(g);
      part.traverse((o) => { o.castShadow = false; });
      (key.startsWith("eyes") ? this.eyes : this.face).add(part);
      this.faceParts.set(key, part);
    }
    for (const [key, part] of this.faceParts) part.visible = wanted.includes(key);
    const { brows, eyes, mouth, flip } = this.tweak, person = this.c.person;
    // Brows stay above the glasses, so the frames never cross them.
    const rims = this.c.extra === "goldGlasses" ? 0.17 : this.c.extra === "glasses" ? 0.155 : 0;
    const low = rims ? 0.03 * h + rims + 0.057 : 0;
    [-1, 1].forEach((s, i) => {
      const part = this.faceParts.get(wanted[2 + i]);
      if (!part) return;
      const [angle, lift] = brows[i], raise = f.raise ?? 0, up = s === flip ? raise : -0.8 * raise;
      const at = browAt(w, h, f, s, !!person);
      adjust(part, at, angle, 0, person ? lift * 0.6 + up * 0.8 : Math.max(low, Math.min(browTop(h), at[1] + lift + up)) - at[1]);
    });
    const lean = f.mouth === "skew" ? flip : 1;
    adjust(this.faceParts.get(wanted[1])!, person ? humanMouthAt : [0, -0.2 * h], mouth.tilt, mouth.x, 0, mouth.w * lean, mouth.h);
    this.eyes.scale.set(eyes[0], this.eyesOpen, 1);
    const [lx, ly] = f.look ?? [0, 0];
    if (this.c.person) {
      // Turning them around the middle of the head keeps the eyes on the curve of the face.
      this.eyes.position.set(0, humanEyeY + ly * 0.4, 0);
      this.eyes.rotation.y = (lx + this.gaze) * 1.6;
    } else this.eyes.position.set(lx + this.gaze, 0.06 * h + ly, 0);
  }

  private get skin() {
    return paint(this.c.color, 0.5);
  }
  private get cloth() {
    const c = this.c;
    if (c.outfit === "suit" || c.outfit === "shirt") return paint(c.jacket!, 0.8);
    return c.outfit === "robe" ? paint("#1d1d24", 0.75) : this.skin;
  }

  private buildBody() {
    if (this.c.person) return humanBody(this.c);
    const c = this.c, b = new THREE.Group(), skin = this.skin, cloth = this.cloth;
    if (this.opts.legs) {
      for (const s of [-1, 1]) {
        if (this.opts.seated) {
          link(V(s * 0.22, 0.1, 0.1), V(s * 0.22, 0.08, 0.52), 0.115, DARK, b);
          link(V(s * 0.22, 0.08, 0.52), V(s * 0.22, -0.2, 0.52), 0.1, DARK, b);
          box(0.3, 0.16, 0.44, "#2b221d", [s * 0.22, -0.23, 0.6], b, 0.07);
          continue;
        }
        cyl(0.1, 0.1, LEG, c.jacket ? DARK : GUNMETAL, [s * 0.22, LEG / 2 - LEG, 0], b, 14);
        box(0.3, 0.16, 0.44, c.jacket ? "#2b221d" : skin, [s * 0.22, 0.08 - LEG, 0.07], b, 0.07);
      }
    }
    cyl(0.13, 0.15, 0.18, GUNMETAL, [0, 1.14, 0], b, 18);
    if (c.outfit === "robe") {
      const pts = [[0.98, 0], [0.98, 0.05], [0.8, 0.55], [0.6, 0.95], [0.42, 1.12]].map((p) => new THREE.Vector2(p[0], p[1]));
      const o = mesh(new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(16), 32), cloth, [0, 0, 0], b);
      o.scale.z = 0.72;
      cyl(0.42, 0.42, 0.03, cloth, [0, 1.12, 0], b, 32).scale.z = 0.72;
      for (const s of [-1, 1]) slab(polygon([[s * 0.02, 0], [s * 0.29, 0.05], [s * 0.17, -0.33]]), 0.03, "#f7f4ec", [0, 1.12, 0.33], b, 0.01).rotation.x = -0.56;
      return b;
    }
    const bw = c.head === "juror" ? 0.82 : c.head === "small" ? 0.84 : 0.96;
    mesh(new RoundedBoxGeometry(bw, 1.06, 0.64, 4, 0.2), cloth, [0, 0.53, 0], b);
    const z = 0.325;
    if (c.outfit === "suit") {
      slab(polygon([[-0.22, 1], [0.22, 1], [0, 0.42]]), 0.012, "#fbf8f0", [0, 0, z - 0.02], b, 0.004);
      const x = c.looseTie ? 0.03 : 0, top = c.looseTie ? 0.9 : 0.96;
      slab(polygon([[-0.055 + x, top], [0.055 + x, top], [0.075 + x, 0.55], [x, 0.47], [-0.075 + x, 0.55]]), 0.02, c.tie!, [0, 0, z], b, 0.006);
      for (const s of [-1, 1]) slab(polygon([[s * 0.2, 1.03], [s * 0.34, 0.92], [s * 0.27, 0.8], [s * 0.33, 0.76], [s * 0.01, 0.38]]), 0.02, c.lapel!, [0, 0, z - 0.005], b, 0.008);
      ball(0.032, GOLD, [0, 0.27, z], b, undefined, 12);
    }
    if (c.outfit === "shirt") {
      slab(roundRect(0.1, 0.86, 0.02), 0.012, "#7c8085", [0, 0.5, z - 0.012], b, 0.003);
      for (let i = 0; i < 4; i++) ball(0.026, "#f2eee3", [0, 0.22 + i * 0.2, z + 0.012], b, undefined, 10);
      for (const s of [-1, 1]) slab(polygon([[s * 0.02, 1], [s * 0.25, 1.05], [s * 0.16, 0.74]]), 0.02, "#a3a7ab", [0, 0, z], b, 0.008);
    }
    if (c.outfit === "panel") {
      // A gauge. The needle never moves and points the same way on everybody, so nobody can take
      // it for a lie detector.
      const y = 0.52;
      cyl(0.21, 0.21, 0.05, GUNMETAL, [0, y, z], b, 40).rotation.x = Math.PI / 2;
      cyl(0.17, 0.17, 0.05, PLATE, [0, y, z + 0.008], b, 40).rotation.x = Math.PI / 2;
      for (let i = 0; i < 5; i++) {
        const a = Math.PI * (0.1 + 0.2 * i), c = Math.cos(a), q = Math.sin(a);
        link(V(c * 0.115, y + q * 0.115, z + 0.034), V(c * 0.135, y + q * 0.135, z + 0.034), 0.009, INK, b, 6);
      }
      link(V(0, y - 0.03, z + 0.04), V(0.07, y + 0.075, z + 0.04), 0.013, "#d5635a", b, 8);
      ball(0.028, GUNMETAL, [0, y - 0.03, z + 0.04], b, undefined, 12);
    }
    if (c.badge) {
      cyl(0.13, 0.13, 0.03, "#f7f4ec", [0.18, 0.72, z], b).rotation.x = Math.PI / 2;
      cyl(0.08, 0.08, 0.035, GOLD, [0.18, 0.72, z + 0.006], b).rotation.x = Math.PI / 2;
    }
    if (isWorn(c.prop)) addWornProp(c.prop as never, b);
    if (c.extra === "bowTie" || c.extra === "pearls") addExtra(c.extra, this.size, 0, new THREE.Group(), b);
    return b;
  }

  private buildHead() {
    if (this.c.person) return humanHead(this.c.person);
    const c = this.c, H = new THREE.Group(), skin = this.skin;
    const [w, h, d, r] = HEADS[c.head], zf = d / 2;
    const size = { ...this.size, r, shape: c.head };
    addSkull(size, skin, H, c.head === "juror" ? 3 : 5);
    addPlate(size, H);
    for (const s of [-1, 1]) {
      cyl(0.17, 0.17, 0.12, GUNMETAL, [s * (w / 2 + 0.02), 0, 0], H).rotation.z = Math.PI / 2;
      cyl(0.1, 0.1, 0.15, skin, [s * (w / 2 + 0.03), 0, 0], H).rotation.z = Math.PI / 2;
    }
    if (c.antenna !== "none") {
      const t = h / 2;
      const tip = c.antennaColor === "gold" ? GOLD : c.antennaColor ?? skin;
      if (c.antenna === "bent") {
        link(V(0, t, 0), V(0.02, t + 0.17, 0), 0.025, GUNMETAL, H);
        link(V(0.02, t + 0.17, 0), V(0.17, t + 0.28, 0), 0.025, GUNMETAL, H);
        ball(0.075, tip, [0.2, t + 0.3, 0], H);
      } else {
        const L = c.antenna === "straight" ? 0.22 : 0.13;
        link(V(0, t, 0), V(0, t + L, 0), 0.025, GUNMETAL, H);
        ball(0.075, tip, [0, t + L + 0.05, 0], H);
      }
    }
    if (c.hat) addHat(c.hat, size, H);
    if (c.extra === "glasses" || c.extra === "goldGlasses" || c.extra === "mustache") addExtra(c.extra, this.size, zf, H, H);
    return H;
  }

  private buildArms(pose: Pose) {
    const c = this.c, skin = this.skin, cloth = this.cloth, robe = c.outfit === "robe";
    let P = POSES[pose];
    const left = pose === "point" && !!this.opts.pointsLeft;
    if (left) P = [P[2], P[3], P[0], P[1]].map(([x, y, z]) => [-x, y, z]) as typeof P;
    const sx = robe ? 0.52 : c.head === "small" ? 0.44 : 0.5, sy = 0.86, r = robe ? 0.17 : 0.125;
    const build = (s: -1 | 1) => {
      if (c.person) return humanArm(c, pose, s, !!this.opts.pointsLeft);
      const g = new THREE.Group(), carried = carriedIn(c, pose, s);
      const [E, Hd] = (s < 0 ? [P[0], P[1]] : [P[2], P[3]]).map((p) => V(...p));
      const S = V(s * sx, sy, 0);
      const shoulder = new THREE.Group();
      shoulder.position.copy(S).negate();
      g.add(shoulder);
      ball(r + 0.02, cloth, S.toArray(), shoulder, undefined, 32);
      link(S, E, r, cloth, shoulder, 32);
      const mid = E.clone().lerp(Hd, 0.72);
      link(E, mid, r * 0.95, cloth, shoulder, 32);
      if (c.outfit === "suit") link(E.clone().lerp(Hd, 0.74), E.clone().lerp(Hd, 0.8), r * 0.86, "#fbf8f0", shoulder, 32);
      link(mid, Hd, 0.07, skin, shoulder);
      ball(0.135, skin, Hd.toArray(), shoulder, undefined, 32);
      const dir = Hd.clone().sub(E).normalize();
      if (pose === "point" && left === s < 0) link(Hd, Hd.clone().addScaledVector(dir, 0.27), 0.05, skin, shoulder);
      else if (s > 0 && c.prop && c.prop !== "folder" && (pose === "hold" || pose === "gavel") && !isWorn(c.prop)) {
        addHeldProp(c.prop, [Hd.x, Hd.y, Hd.z], skin, s, this.opts.outdoors ? 0.02 - LEG : 0.42, shoulder);
      } else if (carried) addCarriedByRobot(carried, [Hd.x, Hd.y, Hd.z], skin, s, shoulder);
      else ball(0.06, skin, [Hd.x - s * 0.09, Hd.y + 0.08, Hd.z + 0.05], shoulder, undefined, 12);
      const arm = bake(g);
      arm.position.copy(S);
      return arm;
    };
    return { left: build(-1), right: build(1) };
  }
}

// ---- Face parts. The face group's origin is the middle of the face plate, just in front of it. ----

function buildEyes(g: THREE.Group, w: number, size: number) {
  const ew = 0.075 * size, eh = 0.125 * size, ex = w * 0.2;
  for (const s of [-1, 1]) {
    ball(1, paint(INK, 0.25), [s * ex, 0, 0], g, [ew, eh, 0.03]);
    ball(1, paint("#ffffff", 1, 0, 1), [s * ex + ew * 0.32, eh * 0.4, 0.028], g, [ew * 0.3, eh * 0.26, 0.012], 12);
  }
}
// Turns, moves and stretches a part of the face around a point on it.
function adjust(part: THREE.Object3D, [x, y]: [number, number], angle: number, dx: number, dy: number, sx = 1, sy = 1) {
  const c = Math.cos(angle), q = Math.sin(angle);
  part.scale.set(sx, sy, 1);
  part.rotation.z = angle;
  part.position.set(x + dx - (c * x * sx - q * y * sy), y + dy - (q * x * sx + c * y * sy), 0);
}
// Any higher and a brow would leave the face plate, or run into a hat.
const browTop = (h: number) => 0.34 * h - 0.025;
function browAt(w: number, h: number, f: Face, s: number, person: boolean): [number, number] {
  if (person) return humanBrowAt(f, s);
  return [s * w * 0.2, Math.min(0.06 * h + 0.125 * f.eye + 0.075 + (f.brow?.[1] ?? 0), browTop(h))];
}
function buildBrows(g: THREE.Group, w: number, h: number, f: Face, s: -1 | 1) {
  const a = f.brow![0] * s, [x, y] = browAt(w, h, f, s, false);
  const c = Math.cos(a) * 0.1, q = Math.sin(a) * 0.1;
  link(V(x - c, y - q, 0.01), V(x + c, y + q, 0.01), 0.022, INK, g, 8);
}
function buildMouth(g: THREE.Group, h: number, mouth: Face["mouth"]) {
  const y = -0.2 * h, ink = paint(INK, 0.5), tongue = "#d5635a";
  if (mouth === "flat") link(V(-0.09, y, 0), V(0.09, y, 0), 0.017, ink, g, 8);
  if (mouth === "wide") link(V(-0.135, y, 0), V(0.135, y, 0), 0.02, ink, g, 8);
  if (mouth === "small") link(V(-0.045, y, 0), V(0.045, y, 0), 0.02, ink, g, 8);
  if (mouth === "smile") tube([-3, -2, -1, 0, 1, 2, 3].map((i) => [i * 0.04, y - 0.03 + 0.06 * (i / 3) ** 2, 0] as Vec), 0.017, ink, g, 32);
  if (mouth === "frown") tube([-3, -2, -1, 0, 1, 2, 3].map((i) => [i * 0.03, y + 0.01 - 0.035 * (i / 3) ** 2, 0] as Vec), 0.017, ink, g, 32);
  if (mouth === "skew") link(V(-0.068, y - 0.018, 0), V(0.068, y + 0.018, 0), 0.018, ink, g, 8);
  if (mouth === "wobble") tube([[-0.12, y - 0.005, 0], [-0.062, y + 0.022, 0], [0, y - 0.014, 0], [0.062, y + 0.022, 0], [0.12, y - 0.008, 0]], 0.018, ink, g);
  if (mouth === "o") ball(1, ink, [0, y, 0], g, [0.05, 0.058, 0.015]);
  if (mouth === "open") {
    slab(roundRect(0.24, 0.15, 0.07), 0.01, ink, [0, y, -0.012], g, 0.004);
    ball(1, tongue, [0, y - 0.04, 0.004], g, [0.075, 0.03, 0.01]);
  }
  if (mouth === "openWide") {
    slab(roundRect(0.33, 0.105, 0.045), 0.01, ink, [0, y, -0.012], g, 0.004);
    ball(1, tongue, [0, y - 0.028, 0.004], g, [0.09, 0.018, 0.01]);
  }
  if (mouth === "openRound") {
    ball(1, ink, [0, y - 0.005, -0.004], g, [0.08, 0.105, 0.015]);
    ball(1, tongue, [0, y - 0.06, 0.009], g, [0.045, 0.028, 0.008]);
  }
  if (mouth === "grin") {
    // Flat on top and round below.
    const D = Array.from({ length: 13 }, (_, i) => [0.125 * Math.cos((i / 12) * Math.PI), 0.03 - 0.115 * Math.sin((i / 12) * Math.PI)] as [number, number]);
    slab(polygon(D), 0.01, ink, [0, y, -0.012], g, 0.012);
    ball(1, tongue, [0, y - 0.05, 0.004], g, [0.06, 0.024, 0.01]);
  }
  if (mouth === "shout") {
    slab(polygon([[-0.2, 0.09], [0.2, 0.09], [0.15, -0.12], [-0.15, -0.12]]), 0.01, ink, [0, y, -0.012], g, 0.02);
    slab(roundRect(0.3, 0.045, 0.01), 0.01, "#ffffff", [0, y + 0.075, 0.012], g, 0.002);
    ball(1, tongue, [0, y - 0.085, 0.012], g, [0.1, 0.035, 0.01]);
  }
}

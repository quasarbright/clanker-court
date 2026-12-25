import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { Look, Looks } from "../game/looks";
import type { Role } from "../game/types";
import { bake, box, mesh } from "./bake";
import type { Vec } from "./bake";
import { lawyerCharacter, witnessCharacter } from "./characters";
import type { Character, Pose } from "./characters";
import { TOP, clouds, courthouse } from "./courthouse";
import { Robot } from "./robot";
import type { Rect } from "./stage";
import { GOLD } from "./wear";

// The courthouse steps, where everything before the trial happens.

export interface Scene {
  // home: the whole building. pick, pair, wait: the two lawyers up close. file: the witnesses.
  kind: "home" | "pick" | "pair" | "wait" | "file";
  role: Role; // the side the player is on
  people: Record<Role, boolean>; // which lawyers somebody is playing. The rest are robots.
  compact: boolean; // a phone, or a short window
  column: boolean; // one column, with the paper below the witnesses
  witnesses: string[]; // ids, in the order of the case file
}
// Where something stands on screen, for the name that goes with it.
export interface Spot { id: string; x: number; y: number; above: boolean; room: number }

const SIDES = ["prosecutor", "defense"] as const;
const SPACING = 1.75;
// The witnesses stand in two rows, the second one up the steps, so nobody hides behind anybody.
const lineup = (i: number, n: number): Vec => {
  const x = (i - (n - 1) / 2) * SPACING;
  return i % 2 ? [x, TOP, 1.6] : [x, 0, 5.4];
};

// A lawyer, as a person and as a robot. Only one of them shows.
interface Lawyer { root: THREE.Group; person: Robot; robot: Robot; shown: Robot }
interface Walk { who: Lawyer; from: THREE.Vector3; to: THREE.Vector3; steps: number }
interface Aim { from: THREE.Vector3; at: THREE.Vector3; fit: [w: number, h: number]; frame: Rect }
const aimAt = (from: Vec, at: Vec, fit: [number, number]) => ({ from: new THREE.Vector3(...from), at: new THREE.Vector3(...at), fit });

function view({ kind, compact, column, witnesses }: Scene, frame: Rect): Omit<Aim, "frame"> {
  if (kind === "file") {
    const wide = SPACING * (Math.max(5, witnesses.length) - 1) + 2.6;
    return column ? aimAt([0, 5.2, 16], [0.15, 1.85, 4], [wide + 1.1 + Math.max(0, witnesses.length - 5) * 0.3, 5.1]) : aimAt([0, 5, 17], [0.15, 2.85, 3], [wide + 2.6, 7.4]);
  }
  if (kind === "home") return compact ? aimAt([0, 2.2, 27], [0, 4.9, 0], [12.6, 11.5]) : aimAt([0, 2.2, 22], [0, 5, 0], [20, 12.6]);
  const fit: [number, number] = compact ? [6.1, 4.4] : [7, 4.1];
  // Where there's height to spare, they stand nearer the middle of it than the bottom.
  const spare = kind === "pick" ? 0 : (fit[0] * frame.h) / frame.w - fit[1];
  return aimAt([0, 1.9, 14.5], [0, 1.65 - Math.min(0.7, Math.max(0, spare / 2)), 6], fit);
}

// The things the lawyers have with them in court.
function carry(r: Robot, side: Role) {
  const g = new THREE.Group();
  if (side === "prosecutor") {
    box(0.44, 0.58, 0.06, "#c9a25c", [0, -0.2, 0.06], g, 0.02);
    box(0.4, 0.54, 0.04, "#fbf8f0", [0.02, -0.17, 0.02], g, 0.01);
  } else {
    box(0.64, 0.42, 0.2, "#6e3f22", [0, -0.33, 0], g, 0.05);
    box(0.66, 0.04, 0.22, GOLD, [0, -0.25, 0], g, 0.01);
    mesh(new THREE.TorusGeometry(0.1, 0.022, 8, 20, Math.PI), "#3b2314", [0, -0.12, 0], g);
  }
  const b = bake(g);
  b.position.set(...r.grip(side === "prosecutor" ? -1 : 1));
  r.root.add(b);
}

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const SIGN = [TOP + 5.95, TOP + 7] as const; // the bottom and top of the name on the building
const NO_HANDS = ["none", "stethoscope", "lanyard"]; // worn, not held

export class Steps {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(40, 1, 1, 160);
  private lawyers: Record<Role, Lawyer>;
  private witnesses: Robot[] = [];
  private lined = ""; // who the witnesses on the steps were built for
  private now: Scene | null = null;
  private size = { w: 1, h: 1 };
  private aim: Aim | null = null; // where the camera is now
  private goal: Aim | null = null; // and where it's going
  private tween: { start: number; ms: number; from: Aim; walks: Walk[] } | null = null;
  private raf = 0;
  private blinkTimer = 0;
  private pixelRatio = Math.min(devicePixelRatio || 1, 2);
  private gone = false;

  constructor(canvas: HTMLCanvasElement) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.shadowMap.autoUpdate = false;
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 0.86;
    r.setPixelRatio(this.pixelRatio);
    canvas.addEventListener("webglcontextrestored", this.onRestored);

    const s = this.scene;
    s.background = new THREE.Color("#b9dbea");
    s.fog = new THREE.Fog("#cfe3e6", 45, 110);
    const gen = new THREE.PMREMGenerator(r);
    s.environment = gen.fromScene(new RoomEnvironment(), 0.04).texture;
    gen.dispose();
    s.environmentIntensity = 0.36;
    const sun = new THREE.DirectionalLight("#fff8ec", 2.6), fill = new THREE.DirectionalLight("#fff3df", 0.5);
    sun.position.set(-9, 15, 14);
    sun.target.position.set(0, 2, 0);
    sun.castShadow = true;
    // The whole building is in one shadow, so a big screen needs a fine one.
    sun.shadow.mapSize.setScalar(Math.min(innerWidth, innerHeight) < 700 ? 2048 : 4096);
    Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 60 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.025;
    sun.shadow.radius = 3;
    fill.position.set(10, 5, 12);
    s.add(new THREE.HemisphereLight("#eef7ff", "#b9a37c", 0.95), sun, sun.target, fill, courthouse(), clouds());

    this.lawyers = { prosecutor: this.lawyer("prosecutor"), defense: this.lawyer("defense") };
    this.scheduleBlink();
  }

  // ---- What the screens call ----

  resize(w: number, h: number) {
    if (w === this.size.w && h === this.size.h) return;
    this.size = { w, h };
    this.renderer.setSize(w, h, false);
    this.invalidate();
  }

  // Show a scene in the part of the screen the controls leave free. Returns where people end up.
  show(scene: Scene, looks: Looks, frame: Rect): Spot[] {
    const before = this.now;
    this.now = scene;
    const file = scene.kind === "file";
    if (file) this.lineUp(scene.witnesses, looks);
    for (const w of this.witnesses) w.root.visible = file;

    const goal = this.goal = this.clearSign({ ...view(scene, frame), frame }, scene);
    const cut = !this.aim || !before || file !== (before.kind === "file") || reducedMotion();
    const moved = !before || before.kind !== scene.kind || before.role !== scene.role;
    const walks: Walk[] = [];
    for (const side of SIDES) {
      const who = this.lawyers[side], picked = scene.kind === "pick" && scene.role === side;
      const r = who.shown = scene.people[side] ? who.person : who.robot;
      who.person.root.visible = r === who.person;
      who.robot.root.visible = r === who.robot;
      who.root.visible = !file;
      r.setFace(scene.kind === "wait" ? "think" : picked ? "pleased" : "neutral");
      r.lightHead();
      const x = scene.kind !== "home" ? 1.45 : scene.compact ? 1.7 : 3.1;
      const to = new THREE.Vector3(side === "prosecutor" ? -x : x, 0, scene.kind === "home" ? 5.4 : picked ? 6.95 : 6.4);
      const far = who.root.position.distanceTo(to), back = before?.kind === scene.kind && !picked;
      if (cut) this.stand(who, to);
      else if (moved || this.tween) walks.push({ who, from: who.root.position.clone(), to, steps: back ? 0 : Math.ceil(far / 0.7) });
    }
    if (cut) {
      this.tween = null;
      this.aim = goal;
    } else if (moved) {
      this.tween = { start: performance.now(), ms: before.kind === scene.kind ? 420 : 850, from: this.aim!, walks };
    } else if (!this.tween) this.aim = goal; // the window or the panel changed size
    this.renderer.shadowMap.needsUpdate = true;
    this.invalidate();
    return this.spots();
  }

  // Which lawyer is at this point of the screen.
  hit(x: number, y: number): Role | null {
    if (this.now?.kind !== "pick" || !this.aim) return null;
    this.point(this.aim);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((x / this.size.w) * 2 - 1, 1 - (y / this.size.h) * 2), this.camera);
    return SIDES.find((s) => ray.intersectObject(this.lawyers[s].root, true).length) ?? null;
  }

  // A small picture of a witness, from the robot that stands on the steps.
  portrait(look: Look, px = 224): string {
    const r = new Robot(witnessCharacter(look), { arms: false, legs: false });
    r.root.rotation.y = -0.28;
    const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 0.1, 20), sun = new THREE.DirectionalLight("#fff8ec", 2.45);
    s.background = new THREE.Color("#dcc9a3");
    s.environment = this.scene.environment;
    s.environmentIntensity = 0.36;
    sun.position.set(-4.5, 10, 8.5);
    s.add(r.root, sun, new THREE.HemisphereLight("#fff6e6", "#a77c52", 0.95));
    cam.position.set(0, 1.95, 5.9);
    cam.lookAt(0, 1.82, 0);
    const g = this.renderer;
    g.setPixelRatio(1);
    g.setSize(px, px, false);
    g.render(s, cam);
    const out = document.createElement("canvas");
    out.width = out.height = px;
    out.getContext("2d")!.drawImage(g.domElement, 0, 0);
    g.setPixelRatio(this.pixelRatio);
    g.setSize(this.size.w, this.size.h, false);
    r.dispose();
    this.render();
    return out.toDataURL();
  }

  // What drawing one frame costs, for the test pages.
  stats() {
    this.render();
    const { calls, triangles } = this.renderer.info.render;
    return { calls, triangles, pixelRatio: this.pixelRatio };
  }

  destroy() {
    this.gone = true;
    cancelAnimationFrame(this.raf);
    clearTimeout(this.blinkTimer);
    this.renderer.domElement.removeEventListener("webglcontextrestored", this.onRestored);
    this.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      (o.material as THREE.MeshStandardMaterial).map?.dispose();
    });
    this.scene.environment?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  // ---- People ----

  private put(c: Character, scale: number, pose: Pose) {
    const r = new Robot(c);
    r.root.scale.setScalar(scale);
    r.setPose(pose);
    r.lightHead();
    this.scene.add(r.root);
    return r;
  }

  private lawyer(side: Role): Lawyer {
    const left = side === "prosecutor", root = new THREE.Group();
    const [person, robot] = [true, false].map((human) => {
      const r = this.put(lawyerCharacter(side, human), left ? 1.06 : 1.04, "hang");
      r.root.rotation.y = left ? 0.2 : -0.2;
      if (!(left && human)) carry(r, side); // a person hugs the folder instead, which is part of the pose
      root.add(r.root);
      return r;
    });
    this.scene.add(root);
    return { root, person, robot, shown: robot };
  }

  private stand({ root }: Lawyer, at: THREE.Vector3) {
    root.position.copy(at);
    root.rotation.z = 0;
    root.scale.y = 1;
  }

  // Robots hop and land with a small squash. People rock from foot to foot.
  private walk({ who, from, to, steps }: Walk, t: number) {
    const k = ease(Math.min(1, t / 0.85)), { root } = who, stride = Math.sin(k * Math.PI * steps);
    this.stand(who, from.clone().lerp(to, k));
    if (!steps) return;
    if (who.shown === who.person) {
      root.position.y += Math.abs(stride) * 0.07;
      root.rotation.z = stride * 0.035;
    } else {
      root.position.y += Math.abs(stride) * 0.27;
      root.scale.y = 1 - 0.09 * Math.sin(Math.PI * Math.max(0, (t - 0.85) / 0.15));
    }
  }

  private lineUp(ids: string[], looks: Looks) {
    const key = JSON.stringify([ids, looks]);
    if (key === this.lined) return;
    this.lined = key;
    for (const w of this.witnesses) w.dispose();
    this.witnesses = ids.filter((id) => looks[id]).map((id) => {
      const r = this.put(witnessCharacter(looks[id]), 1, NO_HANDS.includes(looks[id].prop) ? "hang" : "hold");
      const at = lineup(ids.indexOf(id), ids.length);
      r.root.position.set(...at);
      r.root.rotation.y = -at[0] * 0.05;
      return r;
    });
  }

  private spots(): Spot[] {
    const { kind, witnesses } = this.now!, { w, h } = this.size;
    this.point(this.goal!);
    const on = (x: number, y: number, z: number) => {
      const v = new THREE.Vector3(x, y, z).project(this.camera);
      return { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h };
    };
    if (kind !== "file") return SIDES.map((id) => ({ id, ...on(id === "defense" ? 1.45 : -1.45, 0, 7), above: false, room: Infinity }));
    return witnesses.map((id, i) => {
      const [x, y, z] = lineup(i, witnesses.length), above = i % 2 === 1;
      const p = above ? on(x, y + 3.4, z) : on(x, -0.12, z + 0.4);
      return { id, ...p, above, room: on(x + SPACING * 2, y, z).x - on(x, y, z).x };
    });
  }

  // ---- Drawing. Nothing is drawn while nothing changes. ----

  private onRestored = () => {
    this.renderer.shadowMap.needsUpdate = true;
    this.invalidate();
  };

  private invalidate() {
    if (!this.raf && !this.gone) this.raf = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    this.raf = 0;
    if (this.tween) {
      const { start, ms, from, walks } = this.tween, to = this.goal!;
      const t = Math.min(1, Math.max(0, (now - start) / ms)), k = ease(t);
      const mix = (a: number, b: number) => a + (b - a) * k;
      this.aim = {
        from: from.from.clone().lerp(to.from, k),
        at: from.at.clone().lerp(to.at, k),
        fit: [mix(from.fit[0], to.fit[0]), mix(from.fit[1], to.fit[1])],
        frame: {
          x: mix(from.frame.x, to.frame.x), y: mix(from.frame.y, to.frame.y),
          w: mix(from.frame.w, to.frame.w), h: mix(from.frame.h, to.frame.h),
        },
      };
      for (const w of walks) this.walk(w, t);
      this.renderer.shadowMap.needsUpdate = true;
      if (t === 1) {
        for (const w of walks) this.stand(w.who, w.to);
        this.tween = null;
        this.aim = to;
      } else this.invalidate();
    }
    this.render();
  };

  // The name on the building is either all there or out of the picture, never cut in half.
  private clearSign(aim: Aim, { kind, witnesses }: Scene): Aim {
    if (kind === "home") return aim;
    const file = kind === "file", { x: fx, y: fy, w: fw } = aim.frame;
    const at = (a: Aim, x: number, y: number, z: number) => {
      this.point(a);
      const v = new THREE.Vector3(x, y, z).project(this.camera);
      return { x: ((v.x + 1) / 2) * this.size.w, y: ((1 - v.y) / 2) * this.size.h };
    };
    const whole = (a: Aim) => {
      const l = at(a, -5.2, SIGN[1], 0), r = at(a, 5.2, SIGN[1], 0);
      const beside = l.x > 140 && r.x < this.size.w - 120; // between the corner buttons
      return l.x > fx + 8 && r.x < fx + fw - 8 && l.y > (beside ? 10 : 66);
    };
    if (whole(aim)) return aim;
    // On a wide screen, a step back may be enough to show all of it.
    if (file && fw > 560) {
      for (let s = 1.03; s < 1.3; s += 0.03) {
        const a: Aim = { ...aim, fit: [aim.fit[0] * s, aim.fit[1] * s] };
        if (whole(a)) return a;
      }
    }
    // Otherwise it goes out at the top: slide the picture up while the heads have room, and look down
    // from a little higher, which moves what's far away up more than what's near.
    const room = fy + (file && fw > 560 ? 50 : 4);
    for (let up = 0; up < 6; up += 0.25) {
      const from = aim.from.clone();
      from.y += up;
      const a: Aim = { ...aim, from };
      const over = Math.max(0, at(a, 0, SIGN[0], 0.02).y + 2);
      const head = file ? (witnesses.length > 1 ? at(a, 0, TOP + 3.3, 1.6) : at(a, 0, 3.3, 5.4)) : at(a, 0, 3.75, kind === "pick" ? 6.95 : 6.4);
      if (!over || head.y - over >= room) return { ...a, frame: { ...aim.frame, y: fy - over } };
    }
    return aim;
  }

  private point({ from, at, fit, frame }: Aim) {
    const { w: W, h: H } = this.size, c = this.camera, d = from.distanceTo(at);
    const half = Math.max((fit[1] * H) / (frame.h * 2 * d), (fit[0] * H) / (frame.w * 2 * d));
    c.fov = Math.min(100, THREE.MathUtils.radToDeg(2 * Math.atan(half)));
    c.aspect = W / H;
    c.position.copy(from);
    c.lookAt(at);
    c.setViewOffset(W, H, W / 2 - (frame.x + frame.w / 2), H / 2 - (frame.y + frame.h / 2), W, H);
    c.updateMatrixWorld();
  }

  private render() {
    if (!this.aim) return;
    this.point(this.aim);
    this.renderer.render(this.scene, this.camera);
  }

  private scheduleBlink() {
    if (reducedMotion()) return;
    this.blinkTimer = window.setTimeout(() => {
      const all = this.now?.kind === "file" ? this.witnesses : Object.values(this.lawyers).map((l) => l.shown);
      const r = all[Math.floor(Math.random() * all.length)];
      if (r && this.aim && !document.hidden) {
        r.setBlink(true);
        this.invalidate();
        window.setTimeout(() => {
          r.setBlink(false);
          this.invalidate();
        }, 120);
      }
      this.scheduleBlink();
    }, 1800 + Math.random() * 3200);
  }
}

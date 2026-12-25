import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { Look, Looks } from "../game/looks";
import { buildLooks } from "../game/looks";
import type { Character, FaceName, Pose } from "./characters";
import { DEFENDANT, DEFENSE, JUDGE, JURORS, PROSECUTOR, witnessCharacter } from "./characters";
import { Robot } from "./robot";
import type { RobotOptions } from "./robot";
import type { Lawyer, Seat, Shot, View } from "./direct";
import { JURY_BOX, buildRoom } from "./room";
import type { Vec } from "./bake";

// ---- Cameras ----

interface Camera {
  from: Vec;
  at: Vec;
  // How much of the room, in meters around `at`, has to fit in the part of the screen the
  // controls don't cover. The lens is chosen to fit it, so a view works at any window shape.
  fit: [w: number, h: number];
}
// The camera only travels to or from the wide view. Between close-ups it cuts: on the way it would
// drag somebody's face across the edge, or show an empty room.
const atStand = (v: View) => v === "exam" || v === "witness";
const canTravel = (a: View, b: View) => a === b || a === "wide" || b === "wide";

const NARROW: Partial<Record<View, "bench" | "examClose" | "witnessClose">> = { wide: "bench", exam: "examClose", witness: "witnessClose" };
const VIEWS: Record<View | "bench" | "examClose" | "witnessClose", Camera> = {
  wide: { from: [0, 6.1, 10.6], at: [0, 1.75, -1.3], fit: [14.6, 6.3] },
  bench: { from: [0.4, 4.3, 8.4], at: [0.95, 2.3, -2.6], fit: [6.6, 3.5] }, // the wide view on a narrow screen
  judge: { from: [0, 2.75, 2.2], at: [0, 3.0, -3.2], fit: [2.9, 2.36] },
  witness: { from: [3.5, 2.9, 3.7], at: [3.2, 2.28, -2.0], fit: [3.2, 2.2] },
  witnessClose: { from: [2.4, 2.85, 1.8], at: [3.58, 2.33, -2.0], fit: [2.4, 2.35] }, // the witness alone, on a narrow screen
  exam: { from: [1.7, 2.9, 3.6], at: [2.05, 2.25, -1.7], fit: [4.6, 3.1] },
  examClose: { from: [1.5, 2.9, 3.4], at: [2.55, 2.06, -1.75], fit: [3.5, 2.8] }, // the same without the judge, on a narrow screen
  prosecutor: { from: [0.2, 2.7, 3.7], at: [-4.0, 2.25, 2.8], fit: [2.6, 2.3] },
  defense: { from: [-1.1, 2.75, 3.0], at: [4.05, 2.2, 0.8], fit: [2.7, 2.6] },
  jury: { from: [-1.85, 3.75, 1.5], at: [-4.95, 2.72, -2.2], fit: [4.7, 3.0] },
  statement: { from: [0.8, 3.2, -1.5], at: [-4.35, 2.32, -1.35], fit: [6.6, 3.2] },
  address: { from: [-3.1, 2.7, -2.0], at: [-3.9, 2.2, 0.6], fit: [2.4, 2.65] },
};

// ---- Places ----

interface Place { at: Vec; yaw: number; closeYaw?: number; scale: number }
const PLACES = {
  judge: { at: [0, 1.12, -3.45], yaw: 0, scale: 1.2 },
  stand: { at: [3.45, 0.3, -2.05], yaw: -0.3, closeYaw: -0.5, scale: 1 },
  defendantOnStand: { at: [3.55, 0.17, -2.4], yaw: -0.3, closeYaw: -0.5, scale: 0.95 }, // knees bent, so a little further back
  prosecutor: { at: [-4.25, 0, 2.9], yaw: 0.75, closeYaw: 1.0, scale: 1.06 },
  defense: { at: [4.1, 0, 1.25], yaw: -0.7, closeYaw: -1.0, scale: 1.04 },
  defendant: { at: [5.2, -0.3, 2.2], yaw: -0.75, closeYaw: -1.15, scale: 0.95 },
  asking: { at: [1.68, 0, -1.2], yaw: 0.75, scale: 0.92 }, // by the witness stand
  // A person stands a little closer, or the corner of the bench lines up with their nose and makes it look long.
  askingPerson: { at: [1.9, 0, -1.2], yaw: 0.75, scale: 0.92 },
  floor: { at: [-3.9, 0, 0.6], yaw: 2.95, scale: 1.05 }, // in front of the jury
} satisfies Record<string, Place>;

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const MOVE_MS = 700;
const FOREMAN = 5; // in the middle of the back row
const FOREMAN_SEAT = 1.0;

export interface Rect { x: number; y: number; w: number; h: number }
interface Aim { from: THREE.Vector3; at: THREE.Vector3; fit: [number, number]; frame: Rect }

export class Stage {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(40, 1, 0.1, 60);
  private portraits = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(24, 1, 0.1, 20) };
  private people: Record<"judge" | "defendant" | Lawyer, Robot>;
  private jurors: Robot[] = [];
  private witnesses = new Map<string, Robot>();
  private looks: Looks = {};
  private defendantId = "";
  private shot: Shot | null = null;
  private narrow = false;
  private tight = false; // the same for the views of the witness stand, which need more room
  private size = { w: 1, h: 1 };
  private frame: Rect = { x: 0, y: 0, w: 1, h: 1 };
  private aim: Aim | null = null; // where the camera is now
  private tween: { start: number; from: Aim; to: Aim; yaws: [Robot, number, number][] } | null = null;
  private cutAt = -Infinity;
  private entering: (() => void) | null = null; // what changes once the camera has arrived
  private standing: { start: number; from: number; to: number } | null = null; // the jury's foreman
  private fill!: THREE.DirectionalLight;
  private side!: THREE.DirectionalLight;
  private briefcase: THREE.Object3D;
  private swing: { robot: Robot; start: number; kind: "raise" | "gavel"; landed?: boolean } | null = null;
  onGavel = () => {}; // when it lands
  private raf = 0;
  private timers = { talk: 0, blink: 0, face: 0 };
  private leans: { robot: Robot; start: number; from: number }[] = []; // heads tipping to one side
  private talking = false;
  private pixelRatio: number;
  private frames: number[] = [];
  private gone = false;
  private lawyers: Record<Lawyer, Character>;

  constructor(canvas: HTMLCanvasElement, lawyers: Record<Lawyer, Character> = { prosecutor: PROSECUTOR, defense: DEFENSE }) {
    this.lawyers = lawyers;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    const r = this.renderer;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.shadowMap.autoUpdate = false;
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 0.86;
    // Phones report 3, which triples the work for a difference nobody sees at that size.
    this.pixelRatio = Math.min(devicePixelRatio || 1, 2);
    r.setPixelRatio(this.pixelRatio);
    canvas.addEventListener("webglcontextrestored", this.onRestored);

    this.scene.background = this.portraits.scene.background = new THREE.Color("#e9dcc0");
    this.light(this.scene, true);
    this.light(this.portraits.scene, false);
    const room = buildRoom();
    this.scene.add(room);
    this.briefcase = room.getObjectByName("briefcase")!;

    this.people = {
      judge: this.seat(JUDGE, PLACES.judge, { legs: false }),
      prosecutor: this.seat(lawyers.prosecutor, PLACES.prosecutor),
      defense: this.seat(lawyers.defense, PLACES.defense, { pointsLeft: true }),
      defendant: this.seat(DEFENDANT, PLACES.defendant, { seated: true }),
    };
    this.people.judge.setPose("gavel");
    this.people.judge.turnHead(0, 0.08);

    const box = new THREE.Group();
    box.position.set(...JURY_BOX.position);
    box.rotation.y = JURY_BOX.yaw;
    this.scene.add(box);
    JURORS.forEach((c, i) => {
      const back = i >= 4;
      const j = new Robot(c, { legs: false, arms: false });
      // The back row sits higher and between the front row's heads, so every face shows.
      j.root.position.set(-1.7 + (i % 4) * 1.04 + (back ? 0.28 : 0), back ? FOREMAN_SEAT : 0.22, back ? -1.05 : -0.02);
      j.root.scale.setScalar(0.84);
      box.add(j.root);
      this.jurors.push(j);
    });
    this.scheduleBlink();
  }

  // ---- What the game calls ----

  setCase(looks: Looks, defendantId: string) {
    this.looks = looks;
    this.defendantId = defendantId;
    for (const w of this.witnesses.values()) w.dispose();
    this.witnesses.clear();
  }

  resize(w: number, h: number) {
    if (w === this.size.w && h === this.size.h) return;
    this.size = { w, h };
    this.renderer.setSize(w, h, false);
    this.invalidate();
  }

  // The part of the screen that isn't covered by controls. The view recenters itself in it.
  setFrame(frame: Rect) {
    const f = this.frame;
    if (f.x === frame.x && f.y === frame.y && f.w === frame.w && f.h === frame.h) return;
    const first = !this.aim;
    this.frame = frame;
    this.tight = frame.w < 560 || frame.w < frame.h * 1.7;
    this.narrow = frame.w < 560 || frame.w < frame.h * 1.35;
    // The text box changes height with the line, just after a cut. That belongs to the cut, so the
    // camera doesn't drift under the first words.
    const cutting = !this.tween && performance.now() - this.cutAt < 300;
    if (!this.shot) return;
    if (!this.entering) this.hideStragglers(); // there may be room for more people now, or for fewer
    this.moveTo(this.shot, first || cutting);
  }

  show(shot: Shot) {
    const before = this.shot, viewBefore = before && this.view;
    this.shot = shot;
    clearTimeout(this.timers.face);
    for (const r of this.everyone()) r.setBlink(false);
    this.setTalking(false);

    const onStand = shot.witnessId === this.defendantId ? this.people.defendant : this.witness(shot.witnessId);
    for (const w of this.witnesses.values()) w.root.visible = w === onStand;
    const shouting = Object.values(shot.faces).includes("shout");
    const cut = !before || reducedMotion() || shouting || before.addressing !== shot.addressing
      || before.witnessId !== shot.witnessId || before.examiner !== shot.examiner || !canTravel(viewBefore!, this.view);
    // While the camera travels, whoever just spoke keeps their face and their pose.
    const arrive = () => {
      this.setFaces(shot);
      this.setPoses(shot);
      this.hideStragglers();
      if (!this.talking) this.speaker()?.setTalking(false); // no moving mouths before the words start
    };
    if (cut) this.cutAt = performance.now();
    if (cut) arrive();
    else {
      if (viewBefore === this.view) this.hideStragglers();
      else this.showEveryone();
      const faces = { ...shot, faces: { ...before.faces, ...shot.faces } };
      if (viewBefore === this.view) this.changeFaces(faces);
      else this.setFaces(faces);
      this.setPoses({ ...shot, poses: { ...before.poses, ...shot.poses } });
    }
    this.entering = cut ? null : arrive;
    this.stand(!!shot.foremanStands);
    this.jurors.forEach((j, i) => j.turnHead(shot.juryTalks ? (i % 2 ? -0.62 : 0.62) : this.view === "wide" ? 0.18 : 0));
    if (shot.gavel && !before?.gavel) this.swing = { robot: this.people.judge, start: performance.now() + (cut || viewBefore === this.view ? 200 : MOVE_MS), kind: "gavel" };
    this.moveTo(shot, cut);
  }

  private setPoses(shot: Shot) {
    this.pose(this.people.judge, this.view === "exam" ? "desk" : "gavel"); // the gavel would hang over the lawyer's head
    for (const who of ["prosecutor", "defense"] as const) {
      this.pose(this.people[who], shot.poses[who] ?? (shot.addressing || shot.examiner === who ? "stand" : "desk"));
    }
  }

  private showEveryone() {
    for (const r of [...Object.values(this.people), ...this.jurors]) r.root.visible = true;
    this.briefcase.visible = true;
  }

  // Close up, the people next to the subject would only be a sleeve or a shoulder at the edge.
  private hideStragglers() {
    const { judge, prosecutor, defense, defendant } = this.people, shot = this.shot!;
    this.showEveryone();
    if (shot.addressing) (shot.addressing === "defense" ? prosecutor : defense).root.visible = false;
    if (atStand(this.view)) {
      // The camera looks right past the defense's table.
      if (shot.examiner !== "defense") defense.root.visible = false;
      if (shot.witnessId !== this.defendantId) defendant.root.visible = false;
      this.briefcase.visible = false;
    }
    // On a narrow screen there's only room for a slice of the lawyer beside a witness's face.
    if (((this.view === "witness" && this.tight) || this.view === "judge") && shot.examiner) this.people[shot.examiner].root.visible = false;
    // Nor for the judge behind the two of them. Close up on an answer, the witness is the one to watch.
    if (this.view === "witness" || (this.view === "exam" && this.tight)) judge.root.visible = false;
    if (this.view === "judge") for (const j of this.jurors) j.root.visible = false;
    this.renderer.shadowMap.needsUpdate = true;
  }

  // The foreman gets up to read the verdict.
  private stand(up: boolean) {
    const y = this.jurors[FOREMAN].root.position, to = FOREMAN_SEAT + (up ? 0.5 : 0);
    if (Math.abs((this.standing?.to ?? y.y) - to) < 0.01) return;
    if (reducedMotion()) y.y = to;
    else this.standing = { start: performance.now() + 100, from: y.y, to };
    this.renderer.shadowMap.needsUpdate = true;
  }

  setTalking(on: boolean) {
    if (on === this.talking) return;
    this.talking = on;
    clearTimeout(this.timers.talk);
    const speaker = this.speaker();
    if (!speaker) return;
    let open = true;
    const flap = () => {
      if (!this.talking) return;
      open = !open;
      speaker.setTalking(open);
      this.invalidate();
      this.timers.talk = window.setTimeout(flap, open ? 130 : 90);
    };
    if (on && !reducedMotion()) flap();
    else speaker.setTalking(!on ? false : true);
    this.invalidate();
  }

  // A small picture of a witness, drawn from the same robot that takes the stand.
  portrait(who: Look | "defendant", px = 112, holding = false, turn = -0.28, above = 0): string {
    const c: Character = who === "defendant" ? DEFENDANT : witnessCharacter(who);
    const r = new Robot(c, { arms: holding, legs: false });
    if (holding) r.setPose("hold");
    r.root.rotation.y = turn;
    const { scene, camera } = this.portraits;
    scene.add(r.root);
    const far = holding ? 7.4 : 5.9;
    camera.position.set(0, (holding ? 1.6 : 1.95) + far * Math.sin(above), far * Math.cos(above));
    camera.lookAt(0, holding ? 1.25 : 1.82, 0);
    const g = this.renderer, old = g.getSize(new THREE.Vector2());
    g.setPixelRatio(1);
    g.setSize(px, px, false);
    g.render(scene, camera);
    const out = document.createElement("canvas");
    out.width = out.height = px;
    out.getContext("2d")!.drawImage(g.domElement, 0, 0);
    g.setPixelRatio(this.pixelRatio);
    g.setSize(old.x, old.y, false);
    r.dispose();
    if (this.aim) this.render();
    return out.toDataURL();
  }

  // Characters standing in a row, for the gallery.
  lineup(out: HTMLCanvasElement, list: Robot[], gap: number, y: number, tall: number, w: number, h: number) {
    const { scene } = this.portraits, camera = new THREE.PerspectiveCamera(18, w / h, 0.1, 60);
    list.forEach((r, i) => { r.root.position.x = (i - (list.length - 1) / 2) * gap; scene.add(r.root); });
    const far = tall / 2 / Math.tan((9 * Math.PI) / 180);
    camera.position.set(0, y + far * 0.06, far);
    camera.lookAt(0, y, 0);
    this.renderer.setPixelRatio(2);
    this.renderer.setSize(w, h, false);
    this.renderer.render(scene, camera);
    out.width = w * 2;
    out.height = h * 2;
    out.getContext("2d")!.drawImage(this.renderer.domElement, 0, 0);
  }

  // What drawing one frame costs, for the test pages.
  stats() {
    this.renderer.shadowMap.needsUpdate = false;
    this.render();
    const { calls, triangles } = this.renderer.info.render;
    return { calls, triangles, geometries: this.renderer.info.memory.geometries, pixelRatio: this.pixelRatio };
  }

  destroy() {
    this.gone = true;
    cancelAnimationFrame(this.raf);
    clearTimeout(this.timers.talk);
    clearTimeout(this.timers.blink);
    clearTimeout(this.timers.face);
    this.renderer.domElement.removeEventListener("webglcontextrestored", this.onRestored);
    this.scene.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.scene.environment?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  // ---- Setting the scene ----

  private light(scene: THREE.Scene, shadows: boolean) {
    scene.environment = this.scene.environment ?? this.environment();
    scene.environmentIntensity = 0.36;
    scene.add(new THREE.HemisphereLight("#fff6e6", "#a77c52", 0.75));
    const sun = new THREE.DirectionalLight("#fff8ec", 2.45);
    sun.position.set(-4.5, 10, 8.5);
    sun.target.position.set(0.6, 0, -1);
    scene.add(sun, sun.target);
    // A soft light from behind the bench, for faces turned toward the jury.
    const fill = new THREE.DirectionalLight("#fff3df", 0.9);
    fill.position.set(1, 5, -9);
    scene.add(fill);
    if (shadows) {
      this.fill = fill;
      fill.target.position.set(-3.9, 1.5, 0.6);
      scene.add(fill.target);
      // And one from the witness's side, for the prosecutor's face at their table.
      const side = new THREE.DirectionalLight("#fff3df", 0.75);
      side.position.set(8, 5, 5);
      this.side = side;
      scene.add(side);
    }
    if (!shadows) return;
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(2048);
    Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 9, bottom: -9, near: 1, far: 30 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.025;
    sun.shadow.radius = 3;
  }
  private environment() {
    const gen = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    const t = gen.fromScene(room, 0.04).texture;
    room.dispose();
    gen.dispose();
    return t;
  }
  private onRestored = () => {
    this.scene.environment = this.portraits.scene.environment = this.environment();
    this.renderer.shadowMap.needsUpdate = true;
    this.invalidate();
  };

  private seat(c: Character, p: Place, opts: RobotOptions = {}) {
    const r = new Robot(c, opts);
    this.put(r, p);
    this.scene.add(r.root);
    return r;
  }
  private put(r: Robot, p: Place) {
    r.root.position.set(...p.at);
    r.root.scale.setScalar(p.scale);
    r.root.rotation.y = p.yaw;
  }

  private witness(id: string | null): Robot | null {
    if (!id || id === this.defendantId) return null;
    let r = this.witnesses.get(id);
    if (!r) {
      // A case saved without looks still gets robots.
      const look = this.looks[id] ?? buildLooks([{ id, name: id, role: "" }])[id];
      const c = witnessCharacter(look);
      r = this.seat(c, PLACES.stand);
      r.setPose(c.prop && c.prop !== "none" && c.prop !== "stethoscope" && c.prop !== "lanyard" ? "hold" : "rail");
      r.turnHead(-0.08);
      this.witnesses.set(id, r);
    }
    return r;
  }

  private get view(): View {
    const s = this.shot!;
    return this.narrow && s.narrowView ? s.narrowView : s.view;
  }

  private facesFor(shot: Shot): [Robot, FaceName][] {
    const face = (seat: Seat): FaceName => shot.faces[seat] ?? "neutral";
    const { judge, prosecutor, defense, defendant } = this.people, w = this.witness(shot.witnessId);
    const testifies = shot.witnessId === this.defendantId;
    return [
      [judge, face("judge")], [prosecutor, face("prosecutor")], [defense, face("defense")],
      [defendant, testifies && shot.faces.witness ? shot.faces.witness : face("defendant")],
      ...(w ? [[w, face("witness")] as [Robot, FaceName]] : []),
      ...this.jurors.map((j, i): [Robot, FaceName] => [j, shot.jurorFaces?.[i] ?? (i === FOREMAN ? face("jury") : "neutral")]), // the foreman speaks
    ];
  }

  private setFaces(shot: Shot) {
    this.leans = [];
    for (const [r, name] of this.facesFor(shot)) {
      r.setFace(name);
      r.lean = r.leaning;
    }
  }

  // In plain sight, a face changes behind a blink, and the head tips over gently.
  private changeFaces(shot: Shot) {
    const speaker = this.speaker(), changing = this.facesFor(shot).filter(([r, name]) => r.expression !== name);
    const listeners = changing.filter(([r]) => r !== speaker);
    for (const [r, name] of changing) if (r === speaker) r.setFace(name);
    if (!listeners.length) return;
    for (const [r] of listeners) r.setBlink(true);
    this.timers.face = window.setTimeout(() => {
      for (const [r, name] of listeners) {
        r.setFace(name);
        r.setBlink(false);
        if (r.lean !== r.leaning) this.leans.push({ robot: r, start: performance.now(), from: r.lean });
      }
      this.invalidate();
    }, 90);
  }

  private speaker(): Robot | null {
    const s = this.shot;
    if (!s?.talking) return null;
    if (s.talking === "jury") return this.jurors[FOREMAN];
    if (s.talking === "witness") return s.witnessId === this.defendantId ? this.people.defendant : this.witness(s.witnessId);
    return this.people[s.talking];
  }

  private pose(r: Robot, pose: Pose) {
    const now = performance.now();
    if (!r.setPose(pose)) return;
    if (pose === "point" && !reducedMotion() && !Object.values(this.shot!.faces).includes("shout")) {
      this.swing = { robot: r, start: now, kind: "raise" };
      r.swing(1);
    }
  }

  private spotFor(who: Lawyer, shot: Shot): Place {
    return shot.addressing === who ? PLACES.floor : shot.examiner === who ? (this.lawyers[who].person ? PLACES.askingPerson : PLACES.asking) : PLACES[who];
  }

  private moveTo(shot: Shot, cut: boolean) {
    const close = this.view !== "wide";
    const { prosecutor, defense, defendant } = this.people;
    const testifies = shot.witnessId === this.defendantId;
    const spots: [Robot, Place][] = [
      [prosecutor, this.spotFor("prosecutor", shot)],
      [defense, this.spotFor("defense", shot)],
      [defendant, testifies ? PLACES.defendantOnStand : PLACES.defendant],
    ];
    const w = this.witness(shot.witnessId);
    if (w) spots.push([w, PLACES.stand]);
    defendant.setPose(testifies ? "rail" : "rest");
    this.people.judge.turnHead(this.view === "exam" ? 0.6 : 0, 0.08);
    this.people.judge.look(this.view === "exam" ? 0.05 : 0);
    // The lawyer at the stand and the witness turn their heads to each other.
    for (const who of ["prosecutor", "defense"] as const) {
      this.people[who].turnHead(shot.examiner === who ? 0.3 : 0);
      this.people[who].look(shot.examiner === who ? 0.045 : 0);
    }
    // The wide answer is seen from further round, so there the head stays a little more open to it.
    const turn = this.view === "witness" && !this.tight ? -0.06 : -0.5;
    for (const r of [w, defendant]) {
      const asked = shot.examiner && (r === w || testifies);
      r?.turnHead(asked ? turn : r === w ? -0.08 : 0);
      r?.look(asked ? -0.045 : 0);
    }

    const yaws: [Robot, number, number][] = [];
    for (const [r, p] of spots) {
      const was = r.root.rotation.y;
      this.put(r, p);
      const yaw = close ? p.closeYaw ?? p.yaw : p.yaw;
      yaws.push([r, cut ? yaw : was, yaw]);
    }
    // People talking to the jury face away from the windows, so they get a light of their own.
    this.fill.intensity = shot.addressing ? 2.6 : 0.9;
    this.side.intensity = shot.examiner ? 1.5 : 0.75; // the lawyer at the stand faces away from them too
    const v = VIEWS[((atStand(this.view) ? this.tight : this.narrow) && NARROW[this.view]) || this.view];
    const to: Aim = {
      from: new THREE.Vector3(...v.from), at: new THREE.Vector3(...v.at), fit: [...v.fit], frame: this.frame,
    };
    // A tall hat pushes the frame up, so its top isn't cut off.
    if (w && atStand(this.view)) {
      const over = Math.max(0, w.top + 0.1 - (to.at.y + to.fit[1] / 2));
      to.at.y += over * 0.7;
      to.fit[1] += over * 0.6;
    }
    // People's hair reaches higher than a robot's head.
    const alone = this.view === "address" ? shot.addressing : this.view === "prosecutor" || this.view === "defense" ? this.view : null;
    if (alone && this.lawyers[alone].person) {
      to.at.y += 0.12;
      to.fit[1] += 0.12;
    }
    if (cut || !this.aim || reducedMotion()) {
      this.tween = null;
      this.aim = to;
      for (const [r, , yaw] of yaws) r.root.rotation.y = yaw;
    } else {
      this.tween = { start: performance.now(), from: this.aim, to, yaws };
      this.frames = [];
    }
    this.renderer.shadowMap.needsUpdate = true;
    this.invalidate();
  }

  // ---- Drawing. Nothing is drawn while nothing changes, which keeps phones cool. ----

  private invalidate() {
    if (!this.raf && !this.gone) this.raf = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    this.raf = 0;
    if (this.tween) {
      const { start, from, to, yaws } = this.tween;
      const t = Math.min(1, Math.max(0, (now - start) / MOVE_MS)), k = ease(t);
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
      for (const [r, a, b] of yaws) r.root.rotation.y = mix(a, b);
      this.renderer.shadowMap.needsUpdate = true;
      this.frames.push(now);
      if (t === 1) {
        this.tween = null;
        this.entering?.();
        this.entering = null;
        this.easeOff();
      } else this.invalidate();
    }
    if (this.standing) {
      const { start, from, to } = this.standing;
      const t = Math.min(1, Math.max(0, (now - start) / 450));
      this.jurors[FOREMAN].root.position.y = from + (to - from) * ease(t);
      this.renderer.shadowMap.needsUpdate = true;
      if (t === 1) this.standing = null;
      else this.invalidate();
    }
    if (this.leans.length) {
      for (const { robot, start, from } of this.leans) {
        robot.lean = from + (robot.leaning - from) * ease(Math.min(1, Math.max(0, (now - start) / 260)));
      }
      this.leans = this.leans.filter((l) => now - l.start < 260);
      this.renderer.shadowMap.needsUpdate = true;
      this.invalidate();
    }
    if (this.swing) {
      const { robot, start, kind } = this.swing;
      const t = (now - start) / (kind === "gavel" ? 420 : 260);
      if (t >= 1) {
        if (kind === "gavel") this.land();
        robot.swing(0);
        this.swing = null;
      } else {
        // Down fast, then back up slowly.
        if (kind === "gavel" && t >= 0.3) this.land();
        if (kind === "gavel") robot.swing(t < 0 ? 0 : t < 0.3 ? (t / 0.3) ** 2 : 1 - ease((t - 0.3) / 0.7));
        else robot.swing(1 - ease(Math.max(0, t)));
        this.invalidate();
      }
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.render();
  };

  private land() {
    if (!this.swing || this.swing.landed) return;
    this.swing.landed = true;
    this.onGavel();
  }

  // If the last camera move was choppy, draw fewer pixels from now on.
  private easeOff() {
    const n = this.frames.length;
    if (n < 5) return;
    const ms = (this.frames[n - 1] - this.frames[0]) / (n - 1);
    if (ms > 28 && this.pixelRatio > 1) {
      this.pixelRatio = Math.max(1, this.pixelRatio * 0.75);
      this.renderer.setPixelRatio(this.pixelRatio);
      this.renderer.setSize(this.size.w, this.size.h, false);
    }
  }

  private render() {
    if (!this.aim) return;
    const { w: W, h: H } = this.size, { from, at, fit, frame } = this.aim, c = this.camera;
    const d = from.distanceTo(at);
    const half = Math.max((fit[1] * H) / (frame.h * 2 * d), (fit[0] * H) / (frame.w * 2 * d));
    const widest = Math.tan(THREE.MathUtils.degToRad(50));
    c.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.min(half, widest)));
    c.aspect = W / H;
    // When the controls leave only a strip and the lens can't go wider, keep the heads and lose the feet.
    const seen = (2 * d * widest * frame.h) / H, up = Math.max(0, (fit[1] - seen) / 2);
    c.position.copy(from);
    c.lookAt(at.x, at.y + up, at.z);
    c.setViewOffset(W, H, W / 2 - (frame.x + frame.w / 2), H / 2 - (frame.y + frame.h / 2), W, H);
    this.renderer.render(this.scene, c);
  }

  private everyone() {
    return [...Object.values(this.people), ...this.jurors, ...[...this.witnesses.values()].filter((w) => w.root.visible)];
  }

  // Now and then somebody blinks.
  private scheduleBlink() {
    if (reducedMotion()) return;
    this.timers.blink = window.setTimeout(() => {
      const all = this.everyone();
      const close = this.speaker();
      const r = close && Math.random() < 0.4 ? close : all[Math.floor(Math.random() * all.length)];
      if (!document.hidden && this.aim && !Object.values(this.shot?.faces ?? {}).includes("shout")) {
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

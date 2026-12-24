import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

// The courtroom is built from many small shapes. Drawing each one separately is what makes a scene
// slow on a phone, so shapes are laid out as ordinary objects and then baked into one mesh, with
// color, roughness and shine stored per vertex. Everything shares the two materials below.

export interface Paint {
  color: string;
  rough: number;
  metal: number;
  glow: number; // 0 to 1, how much of the color shows without any light
  twoSided?: boolean;
}
export const paint = (color: string, rough = 0.62, metal = 0, glow = 0): Paint => ({ color, rough, metal, glow });
export const twoSided = (p: Paint): Paint => ({ ...p, twoSided: true });
type PaintLike = Paint | string;

function sharedMaterial(side: THREE.Side) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 surface;\nvarying vec3 vSurface;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSurface = surface;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSurface;")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = vSurface.x;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = vSurface.y;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb * vSurface.z;");
  };
  return m;
}
const oneSided = sharedMaterial(THREE.FrontSide);
const bothSided = sharedMaterial(THREE.DoubleSide);

export type Vec = [number, number, number];
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export function mesh(g: THREE.BufferGeometry, p: PaintLike, at: Vec = [0, 0, 0], parent?: THREE.Object3D) {
  const o = new THREE.Mesh(g, oneSided);
  o.userData.paint = typeof p === "string" ? paint(p) : p;
  o.position.set(...at);
  parent?.add(o);
  return o;
}
export const box = (w: number, h: number, d: number, p: PaintLike, at: Vec, parent?: THREE.Object3D, r = 0.03, seg = 2) =>
  mesh(new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), p, at, parent);
export const cyl = (a: number, b: number, h: number, p: PaintLike, at: Vec, parent?: THREE.Object3D, seg = 24) =>
  mesh(new THREE.CylinderGeometry(a, b, h, seg), p, at, parent);
export function ball(r: number, p: PaintLike, at: Vec, parent?: THREE.Object3D, scale?: Vec, seg = 20) {
  const o = mesh(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7)), p, at, parent);
  if (scale) o.scale.set(...scale);
  return o;
}
export function link(a: THREE.Vector3, b: THREE.Vector3, r: number, p: PaintLike, parent?: THREE.Object3D, seg = 14) {
  const d = b.clone().sub(a);
  const o = mesh(new THREE.CapsuleGeometry(r, d.length(), 5, seg), p, [0, 0, 0], parent);
  o.position.copy(a).addScaledVector(d, 0.5);
  o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
  return o;
}
export const tube = (pts: Vec[], r: number, p: PaintLike, parent?: THREE.Object3D, seg = 24) =>
  mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => V(...q))), seg, r, 8), p, [0, 0, 0], parent);

export function roundRect(w: number, h: number, r: number) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2, q = Math.PI / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.absarc(x + w - r, y + r, r, -q, 0);
  s.lineTo(x + w, y + h - r);
  s.absarc(x + w - r, y + h - r, r, 0, q);
  s.lineTo(x + r, y + h);
  s.absarc(x + r, y + h - r, r, q, Math.PI);
  s.lineTo(x, y + r);
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return s;
}
export function polygon(pts: [number, number][]) {
  const s = new THREE.Shape();
  pts.forEach((p, i) => (i ? s.lineTo(...p) : s.moveTo(...p)));
  return s;
}
export const slab = (s: THREE.Shape, depth: number, p: PaintLike, at: Vec, parent?: THREE.Object3D, bevel = 0.015) =>
  mesh(
    new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 10 }),
    p, at, parent,
  );

// Merge everything under `group` into one mesh (two if it has two-sided cloth).
export function bake(group: THREE.Object3D): THREE.Group {
  group.updateMatrixWorld(true);
  const inverse = group.matrixWorld.clone().invert();
  const piles: { one: THREE.BufferGeometry[]; both: THREE.BufferGeometry[] } = { one: [], both: [] };
  const color = new THREE.Color();
  group.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const p = o.userData.paint as Paint;
    const src = o.geometry as THREE.BufferGeometry;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", src.getAttribute("position").clone());
    g.setAttribute("normal", src.getAttribute("normal").clone());
    const n = src.getAttribute("position").count;
    g.setIndex(src.index ? Array.from(src.index.array) : Array.from({ length: n }, (_, i) => i));
    g.applyMatrix4(inverse.clone().multiply(o.matrixWorld));
    color.set(p.color);
    const c = new Float32Array(n * 3), s = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      c.set([color.r, color.g, color.b], i * 3);
      s.set([p.rough, p.metal, p.glow], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    g.setAttribute("surface", new THREE.BufferAttribute(s, 3));
    piles[p.twoSided ? "both" : "one"].push(g);
    src.dispose();
  });
  const out = new THREE.Group();
  for (const [pile, mat] of [[piles.one, oneSided], [piles.both, bothSided]] as const) {
    if (!pile.length) continue;
    const m = new THREE.Mesh(mergeGeometries(pile), mat);
    m.castShadow = m.receiveShadow = true;
    out.add(m);
  }
  return out;
}

export function dispose(o: THREE.Object3D) {
  o.traverse((m) => {
    if (m instanceof THREE.Mesh) m.geometry.dispose();
  });
}

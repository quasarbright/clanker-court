import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { HEADS } from "../src/courtroom/characters";
import { paint } from "../src/courtroom/bake";
import { addHat, addPlate, addSkull } from "../src/courtroom/wear";
import { HATS, HUGS, WITNESS_HEADS } from "../src/game/looks";

// The head must never come through a hat. Lines are drawn down at the head from above, and
// wherever there's a hat, they have to meet it first. (The head mirror is only a strap.)
const pairs = HATS.filter((h) => h !== "none").flatMap((hat) => (HUGS[hat] ?? WITNESS_HEADS).map((head) => ({ hat, head })));

describe("hats", () => {
  it.each(pairs)("$hat fits on a $head head", ({ hat, head }) => {
    const [w, h, d, r] = HEADS[head], size = { w, h, d, r, shape: head };
    const skull = new THREE.Group(), worn = new THREE.Group();
    addSkull(size, paint("#fff"), skull);
    addHat(hat, size, worn);
    skull.updateMatrixWorld(true);
    worn.updateMatrixWorld(true);
    const ray = new THREE.Raycaster();
    const highest = (o: THREE.Object3D) => ray.intersectObject(o, true)[0]?.point.y ?? -Infinity;
    const through: string[] = [];
    for (let x = -w / 2; x <= w / 2; x += 0.045) for (let z = -d / 2; z <= d / 2; z += 0.045) {
      ray.set(new THREE.Vector3(x, 3, z), new THREE.Vector3(0, -1, 0));
      const hatAt = highest(worn);
      if (hat !== "headMirror" && hatAt > 0.25 && highest(skull) > hatAt + 0.004) through.push(`${x.toFixed(2)} ${z.toFixed(2)}`);
    }
    expect(through).toEqual([]);
    expect(new THREE.Box3().setFromObject(worn).min.y).toBeLessThan(h / 2 + 0.01); // and it doesn't float
    // Nor does a hat run into the face plate, which would tear a hole in its edge.
    const plate = new THREE.Group(), inPlate: string[] = [];
    addPlate(size, plate);
    const face = new THREE.Box3().setFromObject(plate).expandByScalar(-0.008), v = new THREE.Vector3();
    worn.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const at = o.geometry.getAttribute("position");
      for (let i = 0; i < at.count; i++) {
        if (face.containsPoint(o.localToWorld(v.fromBufferAttribute(at, i)))) inPlate.push(v.toArray().map((n) => n.toFixed(2)).join(" "));
      }
    });
    expect(inPlate).toEqual([]);
  });
});

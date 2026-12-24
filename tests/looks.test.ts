import { expect, test } from "vitest";
import { EXTRAS, HATS, PROPS, WITNESS_COLORS, WITNESS_HEADS, buildLooks } from "../src/game/looks";

const people = ["Night bartender", "Hotel security guard", "Security guard", "Janitor", "Medical examiner", "Neighbor", "Neighbor", "Victim's sister"]
  .map((role, i) => ({ id: `p${i}`, name: `Person ${i}`, role }));

test("every witness gets parts that exist, and no two look alike", () => {
  const looks = buildLooks(people);
  expect(Object.keys(looks)).toEqual(people.map((p) => p.id));
  for (const l of Object.values(looks)) {
    expect(WITNESS_HEADS).toContain(l.head);
    expect(WITNESS_COLORS).toContain(l.color);
    expect(HATS).toContain(l.hat);
    expect(PROPS).toContain(l.prop);
    expect(EXTRAS).toContain(l.extra);
    if (l.hat === "none" && l.prop === "none") expect(l.extra).not.toBe("none");
  }
  expect(new Set(Object.values(looks).map((l) => l.color)).size).toBe(people.length);
});

test("jobs pick fitting parts without the model", () => {
  const l = buildLooks(people);
  expect(l.p0.prop).toBe("tray");
  expect(l.p1).toMatchObject({ hat: "policeCap", prop: "keys" });
  expect(l.p3).toMatchObject({ hat: "scarf", prop: "mop", head: "egg" });
  expect(l.p4).toMatchObject({ hat: "headMirror", prop: "testTube" });
});

test("the model's picks are used when they exist and ignored when they don't", () => {
  const l = buildLooks(people, { p0: { hat: "beret", prop: "rocket", extra: 7 }, p1: null, p5: "hat" });
  expect(l.p0.hat).toBe("beret");
  expect(l.p0.prop).toBe("tray");
  for (const junk of [null, 5, "x", [], { nobody: {} }]) expect(buildLooks(people, junk)).toEqual(buildLooks(people));
});

import { expect, test } from "vitest";
import { createClock } from "../src/clock";
import { toCssVars } from "../src/css";
import { generator, spring } from "../src/generators";
import { toLinear } from "../src/native";

test("linear tween", () => {
  const g = generator({ duration: 2, ease: [0, 0, 1, 1] }, 10, 20);
  expect(g.at(1).value).toBeCloseTo(15, 4);
  expect(g.at(1).velocity).toBeCloseTo(5, 2);
  expect(g.at(2)).toMatchObject({ value: 20, done: true });
  expect(g.at(-1).value).toBe(10);
});

test("critically damped spring", () => {
  const g = generator({ duration: 0.5, bounce: 0 }, 0, 1);
  expect(g.at(0)).toMatchObject({ value: 0, velocity: 0 });
  expect(g.at(0.25).value).toBeCloseTo(0.821026, 5);
  expect(g.at(g.duration)).toMatchObject({ value: 1, velocity: 0, done: true });
});

test("bounce overshoots", () => {
  const g = generator({ duration: 0.5, bounce: 0.3 }, 0, 1);
  const values = Array.from({ length: 100 }, (_, i) => g.at((i / 100) * g.duration).value);
  expect(Math.max(...values)).toBeGreaterThan(1);
});

test("starts with the given velocity", () => {
  expect(generator({ duration: 0.5, bounce: 0 }, 0, 1, 7).at(0).velocity).toBeCloseTo(7, 5);
});

test("zero duration jumps", () => {
  for (const options of [{ duration: 0 }, { duration: 0, bounce: 0 }])
    expect(generator(options, 0, 5).at(0)).toEqual({ value: 5, velocity: 0, done: true });
});

test("never-settling spring is refused", () => {
  expect(() => generator({ duration: 1, bounce: 1 }, 0, 1)).toThrow(RangeError);
  expect(() => generator({ stiffness: 100, damping: 0 }, 0, 1)).toThrow(RangeError);
});

test("a long gap advances one twentieth of a second", () => {
  const deltas: number[] = [];
  let tick!: (now: number) => void;
  createClock((t) => ((tick = t), 1)).add("update", (d) => deltas.push(d));
  tick(0);
  tick(5000);
  expect(deltas[1]).toBeCloseTo(0.05);
});

test("linear() of a linear tween", () => {
  expect(toLinear(generator({ duration: 1, ease: [0, 0, 1, 1] }, 0, 1), 4)).toBe(
    "linear(0, 0.25, 0.5, 0.75, 1)",
  );
});

test("css variables", () => {
  expect(toCssVars({ touch: { duration: 0.25, ease: [0.4, 0, 0.6, 1] } })).toEqual({
    "--touch-duration": "250ms",
    "--touch-ease": "cubic-bezier(0.4, 0, 0.6, 1)",
  });
});

test("import without a window", async () => {
  expect(typeof window).toBe("undefined");
  await expect(import("../src/index")).resolves.toHaveProperty("animate");
});

test("spring() without bounce is a spring", () => {
  expect(generator(spring({ duration: 1 }), 0, 1).duration).toBeGreaterThan(1.2);
});

test("bad ease is refused", () => {
  expect(() => generator({ ease: [2, 0, 0, 1] }, 0, 1)).toThrow(RangeError);
  expect(() => toLinear(generator({ ease: () => NaN }, 0, 1))).toThrow(TypeError);
});

test("debt: a tween starts at the velocity it is given", () => {
  const g = generator({ duration: 1, ease: [0, 0, 1, 1] }, 0, 10, 50);
  expect(g.at(0).velocity).toBeCloseTo(50, 0);
  expect(g.at(1)).toMatchObject({ value: 10, velocity: 0, done: true });
});

test("debt: a very slow spring does not snap", () => {
  const g = generator({ duration: 30, bounce: 0 }, 0, 1);
  expect(g.duration).toBeGreaterThan(30);
  expect(g.at(20).value).toBeLessThan(0.999);
});

test("debt: a bouncy spring is sampled finely for css", () => {
  const { "--a-ease": ease } = toCssVars({ a: { duration: 1.5, bounce: 0.7 } });
  expect(ease!.split(",").length).toBeGreaterThan(90);
});

test("soft: defaults are long and gentle", () => {
  const g = generator({}, 0, 1);
  expect(g.duration).toBe(0.6);
  expect(g.at(0.03).value).toBeLessThan(0.02);
  expect(g.at(0.3).value).toBeGreaterThan(0.6);
});

test("carry: a steep ease or a long duration cannot fling the value", () => {
  for (const ease of [[0, 0.55, 0.45, 1] as const, (t: number) => Math.ceil(t * 4) / 4]) {
    const g = generator({ duration: 0.6, ease }, 50, 200, 100);
    for (let t = 0; t <= 0.6; t += 0.01) {
      expect(g.at(t).value).toBeGreaterThan(40);
      expect(g.at(t).value).toBeLessThan(215);
    }
  }
  const long = generator({ duration: 2 }, 270, 0, 1000);
  for (let t = 0; t <= 2; t += 0.01) expect(long.at(t).value).toBeLessThan(330);
});

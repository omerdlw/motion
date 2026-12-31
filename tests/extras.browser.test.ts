import { createElement as h } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test } from "vitest";
import { animate, bezier, configure, enter, exit, frame } from "../src/index";
import { layout } from "../src/layout";
import { useReducedMotion } from "../src/react";

const box = () => document.body.appendChild(document.createElement("div"));
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
afterEach(() => {
  configure({ reduced: "user", instant: false });
  document.body.replaceChildren();
});

test("bezier is public", () => {
  expect(bezier(0, 0, 1, 1)(0.5)).toBeCloseTo(0.5, 3);
});

test("frame runs until cancelled", async () => {
  let calls = 0;
  const cancel = frame("update", () => calls++);
  await expect.poll(() => calls).toBeGreaterThan(1);
  cancel();
  const after = calls;
  await wait(80);
  expect(calls).toBe(after);
});

test("instant writes the end state", async () => {
  configure({ instant: true });
  const el = box();
  const controls = animate(el, { x: 40, opacity: 0.5 }, { duration: 1, delay: 1 });
  expect([el.style.translate, el.style.opacity, el.getAnimations().length]).toEqual(["40px", "0.5", 0]);
  expect(await controls.finished).toBe("finished");
});

test("works without element.animate", async () => {
  const own = Element.prototype.animate;
  delete (Element.prototype as Partial<Element>).animate;
  try {
    const el = box();
    await animate(el, { x: 10, blur: 4 }, { duration: 1 }).finished;
    expect(el.style.translate).toBe("10px");
    await enter(el, { opacity: 0 }, { duration: 1 }).finished;
    layout(el, () => (el.style.width = "50px"));
    await exit(el, { opacity: 0, blur: 2 }, { duration: 1 });
    expect(el.isConnected).toBe(false);
  } finally {
    Element.prototype.animate = own;
  }
});

test("reduced policy overrides the system preference", () => {
  configure({ reduced: "always" });
  const el = box();
  animate(el, { x: 40, opacity: [0, 1] }, { duration: 1 });
  expect(getComputedStyle(el).translate).toBe("40px");
  expect(Number(getComputedStyle(el).opacity)).toBeLessThan(0.5);
});

test("useReducedMotion follows the policy", async () => {
  const host = box();
  const root = createRoot(host);
  const Probe = () => h("p", null, String(useReducedMotion()));
  flushSync(() => root.render(h(Probe)));
  expect(host.textContent).toBe("false");
  configure({ reduced: "always" });
  await expect.poll(() => host.textContent).toBe("true");
  root.unmount();
});

const durations = (el: Element) =>
  Object.fromEntries(
    el.getAnimations().map((each) => {
      const timing = each.effect!.getTiming();
      const [frame] = (each.effect as KeyframeEffect).getKeyframes();
      return ["opacity" in frame! ? "opacity" : "scale", [timing.duration, timing.delay]];
    }),
  );

test("per property timing", () => {
  const el = box();
  const controls = animate(
    el,
    { opacity: [0, 1], scale: [0, 1] },
    { duration: 1, properties: { opacity: { duration: 0.1, delay: 0.2 } } },
  );
  expect(durations(el)).toEqual({ opacity: [100, 200], scale: [1000, 0] });
  expect(controls.duration).toBe(1);
});

test("translate takes the x entry, else the y entry", () => {
  const el = box();
  animate(el, { x: 10, y: 10 }, { duration: 1, properties: { y: { duration: 0.2 } } });
  expect(el.getAnimations()[0]!.effect!.getTiming().duration).toBe(200);
});

test("a bad property timing starts nothing", () => {
  const el = box();
  expect(() =>
    animate(el, { scale: 2, opacity: 0 }, { duration: 1, properties: { opacity: { duration: NaN } } }),
  ).toThrow(TypeError);
  expect(el.getAnimations()).toHaveLength(0);
});

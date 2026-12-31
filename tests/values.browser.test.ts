import { createElement as h } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test } from "vitest";
import { configure } from "../src/index";
import { m, useDerived, useFollow, useValue } from "../src/react";
import { derive, follow, value } from "../src/store";

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
afterEach(() => {
  configure({ instant: false });
  document.body.replaceChildren();
});

test("set and jump notify once per change", () => {
  const x = value(0);
  const seen: number[] = [];
  x.on((each) => seen.push(each));
  x.set(1);
  x.set(1);
  x.jump(2);
  expect(seen).toEqual([1, 2]);
  expect(x.velocity()).toBe(0);
});

test("set measures velocity and it fades when nothing moves", async () => {
  const x = value(0);
  x.set(0);
  await wait(16);
  x.set(10);
  expect(x.velocity()).toBeGreaterThan(50);
  await wait(80);
  expect(x.velocity()).toBe(0);
});

test("animate reaches the target and reports velocity", async () => {
  const x = value(0);
  const controls = x.animate(100, { duration: 0.3 });
  await expect.poll(() => x.get()).toBeGreaterThan(5);
  expect(x.velocity()).toBeGreaterThan(0);
  expect(x.isAnimating()).toBe(true);
  expect(await controls.finished).toBe("finished");
  expect([x.get(), x.velocity(), x.isAnimating()]).toEqual([100, 0, false]);
});

test("a new animate takes over", async () => {
  const x = value(0);
  const first = x.animate(100, { duration: 0.6, bounce: 0 });
  await expect.poll(() => x.get()).toBeGreaterThan(20);
  const here = x.get();
  x.animate(0, { duration: 0.6, bounce: 0 });
  expect(await first.finished).toBe("stopped");
  expect(x.get()).toBeGreaterThanOrEqual(here - 0.001);
});

test("instant mode jumps", () => {
  configure({ instant: true });
  const x = value(0);
  x.animate(50, { duration: 1 });
  expect([x.get(), x.isAnimating()]).toEqual([50, false]);
});

test("coast lands at from + power * velocity", async () => {
  const x = value(10);
  await x.coast({ velocity: 100, power: 0.25, timeConstant: 0.16 }).finished;
  expect(Math.abs(x.get() - 35)).toBeLessThanOrEqual(0.5);
});

test("derive tracks what it reads now", () => {
  const use = value(1);
  const a = value(2);
  const b = value(3);
  let reads = 0;
  const picked = derive(() => (reads++, use.get() ? a.get() : b.get()));
  expect(picked.get()).toBe(2);
  const seen: number[] = [];
  const off = picked.on((each) => seen.push(each));
  b.set(4);
  use.set(0);
  a.set(9);
  b.set(5);
  expect(seen).toEqual([4, 5]);
  off();
  const before = reads;
  b.set(6);
  expect(reads).toBe(before);
  expect(picked.get()).toBe(6);
});

test("follow approaches the source", async () => {
  const source = value(0);
  const eased = follow(source, { duration: 0.4, bounce: 0 });
  const off = eased.on(() => {});
  source.set(100);
  await expect.poll(() => eased.get()).toBeGreaterThan(0);
  expect(eased.get()).toBeLessThan(100);
  await expect.poll(() => eased.get(), { timeout: 3000 }).toBe(100);
  off();
});

test("a listener may set or unsubscribe during notify", () => {
  const x = value(0);
  const seen: string[] = [];
  const off = x.on((each) => {
    seen.push(`a${each}`);
    off();
    x.set(2);
  });
  x.on((each) => seen.push(`b${each}`));
  x.set(1);
  expect(seen[0]).toBe("a1");
  expect(seen.at(-1)).toBe("b2");
  expect(x.get()).toBe(2);
});

test("m element follows style values without rendering", () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  let renders = 0;
  const x = value(5);
  const fade = value(1);
  const Probe = () => (
    renders++, h(m.div, { style: { x, y: 2, opacity: fade, "--gap": fade, width: 10 } as object })
  );
  flushSync(() => root.render(h(Probe)));
  const el = host.firstElementChild as HTMLElement;
  expect([el.style.translate, el.style.opacity, el.style.width]).toEqual(["5px 2px", "1", "10px"]);
  x.set(30);
  fade.set(0.5);
  expect([el.style.translate, el.style.opacity, el.style.getPropertyValue("--gap")]).toEqual([
    "30px 2px",
    "0.5",
    "0.5",
  ]);
  expect(renders).toBe(1);
  root.unmount();
  x.set(40);
  expect(el.style.translate).toBe("30px 2px");
});

test("value hooks", () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  let x!: ReturnType<typeof value<number>>;

  const Probe = ({ factor }: { factor: number }) => {
    x = useValue(2);
    const scaled = useDerived(() => x.get() * factor);
    const soft = useFollow(x, { duration: 0.2 });
    return h(m.div, { style: { width: scaled, height: soft } as object });
  };
  flushSync(() => root.render(h(Probe, { factor: 2 })));
  const el = host.firstElementChild as HTMLElement;
  expect([el.style.width, el.style.height]).toEqual(["4px", "2px"]);
  flushSync(() => root.render(h(Probe, { factor: 3 })));
  expect(el.style.width).toBe("6px");
  x.set(4);
  expect(el.style.width).toBe("12px");
  root.unmount();
});

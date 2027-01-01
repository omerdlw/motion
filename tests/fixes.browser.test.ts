import { createElement as h, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test } from "vitest";
import { animate, configure, recipe } from "../src/index";
import { layout } from "../src/layout";
import { m, Presence } from "../src/react";
import { transition } from "../src/page";
import { inView } from "../src/scroll";

afterEach(() => document.body.replaceChildren());

const box = (parent: Element = document.body, css = "") => {
  const el = parent.appendChild(document.createElement("div"));
  el.style.cssText = css;
  return el;
};
const frames = async (ms: number) => {
  const until = performance.now() + ms;
  while (performance.now() < until) await new Promise((done) => requestAnimationFrame(done));
};

test("recipe: enter and exit stagger parts that share a name", async () => {
  const root = box();
  for (let i = 0; i < 3; i++) box(root).dataset.part = "row";
  const rows = [...root.children];
  const look = { opacity: 0, timing: { duration: 1, delay: (i: number) => i * 0.2 } };
  const bound = recipe({ parts: { row: { enter: look, exit: look } } }).attach(root);
  const delays = () => rows.map((row) => row.getAnimations()[0]!.effect!.getTiming().delay);
  expect(delays()).toEqual([0, 200, 400]);
  for (const row of rows) for (const animation of row.getAnimations()) animation.finish();
  await frames(50);
  void bound.exit({ remove: false });
  expect(delays()).toEqual([0, 200, 400]);
});

test("onUpdate reports the mean progress of staggered elements", () => {
  const seen: number[] = [];
  const list = [box(), box()];
  const controls = animate(
    list,
    { opacity: [0, 1] },
    { duration: 1, ease: [0, 0, 1, 1], delay: (i) => i, onUpdate: (p) => seen.push(p) },
  );
  controls.pause();
  controls.time = 1;
  return expect.poll(() => seen.at(-1)).toBeCloseTo(0.5, 2);
});

test("layout reports its end once when motion is reduced or instant", async () => {
  for (const settings of [{ reduced: "always" }, { instant: true }] as const) {
    configure(settings);
    const root = box(document.body, "width:300px");
    const item = box(root, "width:20px;height:20px");
    const seen: number[] = [];
    layout(root, () => (item.style.marginLeft = "100px"), { onUpdate: (p) => seen.push(p) });
    await frames(100);
    expect(seen).toEqual([1]);
    configure({ reduced: "user", instant: false });
  }
});

test("a finished control plays again after the newer one is cancelled", async () => {
  const el = box();
  const old = animate(el, { opacity: [0, 0.3] }, { duration: 0.05 });
  await old.finished;
  animate(el, { opacity: 1 }, { duration: 1 }).cancel();
  old.play();
  expect(el.getAnimations()).toHaveLength(1);
});

test("onExitComplete is called once the child is out of the document", async () => {
  const host = box();
  const root = createRoot(host);
  const seen: unknown[] = [];
  const draw = (open: boolean) =>
    flushSync(() =>
      root.render(
        h(Presence, { onExitComplete: () => seen.push(host.querySelector("#a")) },
          open ? h(m.div, { key: "a", id: "a", exit: { opacity: 0 }, timing: { duration: 0.05 } }) : null),
      ),
    );
  draw(true);
  draw(false);
  await expect.poll(() => seen).toEqual([null]);
  root.unmount();
});

test("popLayout frees a plain element around m elements", () => {
  const host = box();
  const root = createRoot(host);
  const ref = { current: null as HTMLDivElement | null };
  const draw = (open: boolean) =>
    flushSync(() =>
      root.render(
        h("section", { style: { position: "relative" } },
          h(Presence, { mode: "popLayout" },
            open ? h("div", { key: "w", ref }, h(m.div, { exit: { opacity: 0 }, style: { height: 40 } })) : null),
          h("p", { id: "after", style: { margin: 0 } })),
      ),
    );
  draw(true);
  const wrapper = ref.current!;
  expect(wrapper).not.toBeNull();
  draw(false);
  expect(getComputedStyle(wrapper).position).toBe("absolute");
  expect(host.querySelector<HTMLElement>("#after")!.offsetTop).toBe(0);
  root.unmount();
});

test("m can be turned into a string", async () => {
  expect(String(m)).toBe("[object Object]");
  expect(JSON.stringify(m)).toBe("{}");
  expect(await Promise.resolve(m)).toBe(m);
});

test("copies of a canvas keep its drawing", async () => {
  const root = box();
  const canvas = box(root).appendChild(document.createElement("canvas"));
  canvas.parentElement!.dataset.carry = "c";
  canvas.width = canvas.height = 10;
  const paint = canvas.getContext("2d")!;
  paint.fillStyle = "rgb(255, 0, 0)";
  paint.fillRect(0, 0, 10, 10);
  const run = transition(() => new Promise<void>(() => {}), { root: () => root });
  const copy = document.querySelector<HTMLCanvasElement>("[data-flying] canvas")!;
  expect([...copy.getContext("2d")!.getImageData(5, 5, 1, 1).data]).toEqual([255, 0, 0, 255]);
  run.cancel();
});

test("inView: all fires for an element taller than the view, once cleans up on stop", async () => {
  const container = box(document.body, "height:100px;width:100px;overflow:auto");
  box(container, "height:200px");
  const tall = box(container, "height:350px");
  box(container, "height:200px");
  const seen: string[] = [];
  const stop = inView(tall, () => (seen.push("in"), () => seen.push("out")), {
    root: container,
    amount: "all",
    once: true,
  });
  await frames(100);
  expect(seen).toEqual([]);
  container.scrollTop = 320;
  await frames(100);
  expect(seen).toEqual(["in"]);
  stop();
  stop();
  expect(seen).toEqual(["in", "out"]);
});

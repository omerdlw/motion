import { createElement as h, Fragment, type ReactNode, startTransition, StrictMode, Suspense, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot, hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { LayoutGroup, m, Presence, usePresence } from "../src/react";
import { expect, test, vi } from "vitest";
import { layout } from "../src/layout";
import { transition } from "../src/page";
import { inView, scroll, scrollTo } from "../src/scroll";
import { animate, createMotion, enter, exit, hover, press, recipe, spring } from "../src/index";
import { directionalBlur, stretch, trail } from "../src/effects";

test("animates a number and resolves", async () => {
  const seen: number[] = [];
  const c = animate(0, 100, { duration: 0.1, onUpdate: (v) => seen.push(v) });
  await expect(c.finished).resolves.toBe("finished");
  expect(seen.at(-1)).toBe(100);
  expect(() => {
    c.pause();
    c.cancel();
    c.reverse();
  }).not.toThrow();
});

test("cancel resolves and returns to the start", async () => {
  let last = -1;
  const c = animate(0, 100, { duration: 1, onUpdate: (v) => (last = v) });
  c.cancel();
  await expect(c.finished).resolves.toBe("cancelled");
  expect(last).toBe(0);
});

test("reverse runs back to the start", async () => {
  let last = -1;
  const c = animate(0, 100, { duration: 0.1, ease: [0, 0, 1, 1], onUpdate: (v) => (last = v) });
  c.time = 0.05;
  c.reverse();
  await c.finished;
  expect(last).toBe(0);
});

test("NaN is refused", () => {
  expect(() => animate(0, NaN)).toThrow(TypeError);
});

const box = () => document.body.appendChild(document.createElement("div"));

test("writes the final style and frees the animation", async () => {
  const el = box();
  await animate(el, { opacity: 0, backgroundColor: "rgb(255, 0, 0)" }, { duration: 0.05 }).finished;
  expect(el.style.opacity).toBe("0");
  expect(el.style.backgroundColor).toBe("rgb(255, 0, 0)");
  expect(el.getAnimations()).toHaveLength(0);
});

test("stop leaves it where it is, cancel puts it back", async () => {
  const el = box();
  const a = animate(el, { opacity: [1, 0] }, { duration: 1, ease: [0, 0, 1, 1] });
  a.time = 0.5;
  a.stop();
  expect(Number(el.style.opacity)).toBeCloseTo(0.5, 1);
  const b = animate(el, { opacity: 1 }, { duration: 1 });
  b.cancel();
  expect(Number(el.style.opacity)).toBeCloseTo(0.5, 1);
  await expect(b.finished).resolves.toBe("cancelled");
});

test("reverse ends on the start value", async () => {
  const el = box();
  const c = animate(el, { opacity: [1, 0] }, { duration: 0.1 });
  c.time = 0.05;
  c.reverse();
  await frames(300);
  await expect(c.finished).resolves.toBe("finished");
  expect(el.style.opacity).toBe("1");
});

async function frames(ms: number) {
  const until = performance.now() + ms;
  while (performance.now() < until) await new Promise((done) => requestAnimationFrame(done));
}

test("reverse after the end plays back", async () => {
  const el = box();
  const c = animate(el, { opacity: [1, 0] }, { duration: 0.05 });
  await c.finished;
  c.reverse();
  await frames(200);
  expect(el.style.opacity).toBe("1");
});

test("detached and hidden elements still resolve", async () => {
  const hidden = box();
  hidden.style.display = "none";
  for (const el of [document.createElement("div"), hidden])
    await expect(animate(el, { opacity: 0 }, { duration: 0.05 }).finished).resolves.toBe("finished");
});

test("bad targets", async () => {
  expect(() => animate(null as never, { opacity: 0 })).toThrow(TypeError);
  await expect(animate([], { opacity: 0 }).finished).resolves.toBe("finished");
});

test("transforms use separate properties", async () => {
  const el = box();
  await animate(el, { x: 100, scale: 1.04, rotate: 45 }, { duration: 0.05 }).finished;
  expect([el.style.translate, el.style.scale, el.style.rotate]).toEqual(["100px", "1.04", "45deg"]);
  await animate(el, { y: "50%" }, { duration: 0.05 }).finished;
  expect(el.style.translate).toBe("100px 50%");
});

test("stagger", async () => {
  const els = [box(), box(), box()];
  const c = animate(els, { opacity: 0 }, { duration: 0.1, delay: (i) => i * 0.1 });
  expect(c.duration).toBeCloseTo(0.3);
  await c.finished;
  expect(els.map((el) => el.style.opacity)).toEqual(["0", "0", "0"]);
});

const x = (el: Element) => parseFloat(getComputedStyle(el).translate) || 0;

test("a new spring carries position and velocity", () => {
  const el = box();
  const a = animate(el, { x: 1000 }, spring({ duration: 1, bounce: 0 }));
  a.pause();
  a.time = 0.2;
  const before = x(el);
  const b = animate(el, { x: 0 }, spring({ duration: 1, bounce: 0 }));
  b.pause();
  b.time = 0;
  expect(before).toBeGreaterThan(0);
  expect(x(el)).toBeCloseTo(before, 0);
  b.time = 0.016;
  expect(x(el)).toBeGreaterThan(before);
});

test("x interrupted while y is moving", async () => {
  const el = box();
  animate(el, { x: 100, y: 100 }, { duration: 0.1 });
  await animate(el, { x: 0 }, { duration: 0.2 }).finished;
  expect(el.style.translate).toBe("0px 100px");
});

test("a hundred retargets leave one animation", async () => {
  const el = box();
  const all = Array.from({ length: 100 }, (_, i) =>
    animate(el, { scale: i % 2 ? 1 : 1.04 }, { duration: 1 }),
  );
  expect(el.getAnimations()).toHaveLength(1);
  await expect(all[0]!.finished).resolves.toBe("stopped");
});

test("reduced motion jumps the move and keeps the fade", () => {
  const spy = vi.spyOn(window, "matchMedia").mockReturnValue({ matches: true } as MediaQueryList);
  const el = box();
  animate(el, { x: 100, opacity: [1, 0] }, { duration: 1 });
  expect(el.style.translate).toBe("100px");
  expect(el.getAnimations()).toHaveLength(1);
  spy.mockRestore();
});

const linear = { duration: 1, ease: [0, 0, 1, 1] } as const;
const parts = (el: Element) => getComputedStyle(el).translate.split(/ (?![^(]*\))/);

test("mixed units survive interruption and stop", () => {
  const el = box();
  el.style.translate = "-100% 20px";
  const a = animate(el, { x: 0 }, linear);
  a.pause();
  a.time = 0.5;
  const b = animate(el, { x: "-100%" }, linear);
  b.pause();
  b.time = 0;
  expect(parts(el)).toHaveLength(2);
  b.stop();
  expect(el.style.translate).toBe("-50% 20px");

  const other = box();
  const c = animate(other, { x: ["-100%", 0], y: ["100%", 0] }, linear);
  c.pause();
  c.time = 0.5;
  c.stop();
  expect(other.style.translate).toBe("-50% 50%");
});

test("animating y does not retime x", async () => {
  const el = box();
  animate(el, { x: 100 }, { duration: 0.2 });
  animate(el, { y: 100 }, { duration: 3 });
  await frames(500);
  expect(x(el)).toBeCloseTo(100, 0);
});

test("the untouched axis keeps a reversed course and a pause", async () => {
  const el = box();
  const a = animate(el, { x: 100, y: 100 }, { duration: 0.4 });
  a.time = 0.2;
  a.reverse();
  await animate(el, { x: 50 }, { duration: 0.6 }).finished;
  expect(el.style.translate).toBe("50px");

  const other = box();
  const b = animate(other, { x: 100, y: 100 }, linear);
  b.pause();
  b.time = 0.5;
  await animate(other, { x: 0 }, { duration: 0.05 }).finished;
  expect(other.style.translate).toBe("0px 50px");
});

test("a spring retargeted twice in one tick keeps its speed", () => {
  const soft = spring({ duration: 1 });
  const at = (times: number) => {
    const el = box();
    const a = animate(el, { x: 1000 }, soft);
    a.pause();
    a.time = 0.2;
    let b = animate(el, { x: 0 }, soft);
    for (let i = 1; i < times; i++) b = animate(el, { x: 0 }, soft);
    b.pause();
    b.time = 0.016;
    return x(el);
  };
  expect(at(2)).toBeCloseTo(at(1), 0);
});

test("finished resolves in every path", async () => {
  const quiet = vi.spyOn(globalThis, "queueMicrotask").mockImplementation(() => {});
  const thrown = animate(0, 1, {
    duration: 0.05,
    onUpdate: () => {
      throw new Error("x");
    },
  });
  await expect(thrown.finished).resolves.toBe("finished");
  quiet.mockRestore();

  let last = -1;
  const paused = animate(0, 100, { duration: 1, onUpdate: (v) => (last = v) });
  paused.pause();
  paused.time = paused.duration;
  paused.cancel();
  await expect(paused.finished).resolves.toBe("cancelled");
  expect(last).toBe(0);

  const el = box();
  const outside = animate(el, { opacity: 0 }, linear);
  el.getAnimations()[0]!.cancel();
  await frames(100);
  await expect(outside.finished).resolves.toBe("cancelled");
});

test("a number cancelled from another update gets no further tick", async () => {
  const seen: number[] = [];
  let other: ReturnType<typeof animate>;
  animate(0, 1, { duration: 0.1, onUpdate: () => other?.cancel() });
  other = animate(0, 100, { duration: 1, onUpdate: (v) => seen.push(v) });
  await frames(100);
  expect(seen.at(-1)).toBe(0);
});

test("invalid properties and values are refused", () => {
  const el = box();
  for (const bad of [
    { opacity: "abc" },
    { opacity: "" },
    { colr: "red" },
    { backgroundColor: 12 },
    { opacity: [0, 1, 0] },
  ])
    expect(() => animate(el, bad as never)).toThrow(TypeError);
  animate(el, { fillOpacity: 0.5, "background-color": "red" }, linear);
  expect(el.getAnimations()).toHaveLength(2);
  expect(() => animate(0, 1).speed = NaN).toThrow(TypeError);
  expect(() => (animate(0, 1).time = NaN)).toThrow(TypeError);
});

test("a bad ease leaves the running animation alone", () => {
  const els = [box(), box()];
  for (const el of els) animate(el, { x: 100 }, linear);
  expect(() => animate(els, { x: 0 }, { ease: () => NaN })).toThrow(TypeError);
  expect(() => animate(els, { x: 0 }, { ease: [2, 0, 0, 1] })).toThrow(RangeError);
  expect(els.map((el) => el.getAnimations().length)).toEqual([1, 1]);
});

test("cancel restores the inline value there was", () => {
  const el = box();
  animate(el, { width: 100, opacity: [0, 1] }, linear).cancel();
  expect([el.style.width, el.style.opacity]).toEqual(["", ""]);
});

test("reduced motion covers layout and can be cancelled", () => {
  const spy = vi.spyOn(window, "matchMedia").mockReturnValue({ matches: true } as MediaQueryList);
  const el = box();
  const c = animate(el, { x: 100, marginTop: 10, transform: "scale(2)", opacity: [1, 0] }, linear);
  expect(el.getAnimations()).toHaveLength(1);
  c.time = 0.2;
  expect(c.time).toBeCloseTo(0.2);
  c.cancel();
  expect([el.style.translate, el.style.marginTop, el.style.transform]).toEqual(["", "", ""]);
  spy.mockRestore();
});

const pointer = (el: EventTarget, type: string, pointerType = "mouse") =>
  el.dispatchEvent(new PointerEvent(type, { pointerType, button: 0, isPrimary: true, bubbles: false }));
const quick = { duration: 0.05 };

test("hover moves and returns to a clean rest", async () => {
  const el = box();
  hover(el, { scale: 1.2 }, quick);
  pointer(el, "pointerenter");
  await frames(150);
  expect(el.style.scale).toBe("1.2");
  pointer(el, "pointerleave");
  await frames(150);
  expect(el.getAttribute("style") || "").toBe("");
});

test("flicking the pointer ends at rest", async () => {
  const el = box();
  hover(el, { scale: 1.2, x: 10 }, quick);
  for (let i = 0; i < 20; i++) {
    pointer(el, "pointerenter");
    pointer(el, "pointerleave");
  }
  await frames(200);
  expect(el.getAttribute("style") || "").toBe("");
});

test("press wins over hover, then hover comes back", async () => {
  const el = box();
  hover(el, { scale: 1.2 }, quick);
  press(el, { scale: 0.9 }, quick);
  pointer(el, "pointerenter");
  pointer(el, "pointerdown");
  await frames(150);
  expect(el.style.scale).toBe("0.9");
  pointer(window, "pointerup");
  await frames(150);
  expect(el.style.scale).toBe("1.2");
});

test("touch does not hover, keyboard presses", async () => {
  const el = box();
  el.tabIndex = 0;
  hover(el, { scale: 1.2 }, quick);
  press(el, { scale: 0.9 }, quick);
  pointer(el, "pointerenter", "touch");
  await frames(100);
  expect(el.style.scale).toBe("");
  el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
  await frames(150);
  expect(el.style.scale).toBe("0.9");
  window.dispatchEvent(new Event("blur"));
  await frames(150);
  expect(el.style.scale).toBe("");
});

test("removing a behaviour returns to what CSS says", async () => {
  const sheet = document.head.appendChild(document.createElement("style"));
  sheet.textContent = ".dim { opacity: 0.5 }";
  const el = box();
  el.className = "dim";
  const stop = hover(el, { opacity: 1 }, quick);
  pointer(el, "pointerenter");
  await frames(150);
  stop();
  await frames(150);
  expect(el.style.opacity).toBe("");
  expect(getComputedStyle(el).opacity).toBe("0.5");
  pointer(el, "pointerenter");
  await frames(100);
  expect(el.style.opacity).toBe("");
  expect(() => hover(el, { opacity: "abc" })).toThrow(TypeError);
});

test("enter comes from the given look to its own, with no flash", async () => {
  const el = box();
  const c = enter(el, { opacity: 0, y: 16 }, quick);
  expect(getComputedStyle(el).opacity).toBe("0");
  await c.finished;
  await frames(50);
  expect(el.getAttribute("style") || "").toBe("");
});

test("exit animates then removes, unless told not to", async () => {
  const el = box();
  const gone = exit(el, { opacity: 0 }, quick);
  expect(el.isConnected).toBe(true);
  await frames(150);
  await gone;
  expect(el.isConnected).toBe(false);

  const stays = box();
  await exit(stays, { opacity: 0 }, { ...quick, remove: false });
  expect([stays.isConnected, stays.style.opacity]).toEqual([true, "0"]);
  await enter(stays, { opacity: 0 }, quick).finished;
  await frames(50);
  expect(stays.style.opacity).toBe("");
});

test("enter during an exit cancels the removal", async () => {
  const el = box();
  const gone = exit(el, { opacity: 0 }, { duration: 0.3 });
  await frames(100);
  enter(el, { opacity: 0 }, quick);
  await frames(200);
  await gone;
  expect(el.isConnected).toBe(true);
  expect(el.getAttribute("style") || "").toBe("");
});

test("hover during an exit does not stop it", async () => {
  const el = box();
  hover(el, { opacity: 1 }, quick);
  press(el, { opacity: 0.8 }, quick);
  const gone = exit(el, { opacity: 0 }, { duration: 0.2 });
  pointer(el, "pointerenter");
  pointer(el, "pointerdown");
  await frames(350);
  await gone;
  expect(el.isConnected).toBe(false);
  pointer(window, "pointerup");
});

const card = () => {
  const root = box();
  const image = root.appendChild(document.createElement("div"));
  image.dataset.part = "image";
  return { root, image };
};

test("a recipe drives its parts from the root", async () => {
  const { root, image } = card();
  const bound = recipe({
    press: { scale: 0.97, timing: quick },
    parts: { image: { hover: { scale: 1.04, timing: quick } } },
  }).attach(root);
  const late = root.appendChild(document.createElement("div"));
  late.dataset.part = "image";
  pointer(root, "pointerenter");
  pointer(root, "pointerdown");
  await frames(150);
  expect([root.style.scale, image.style.scale, late.style.scale]).toEqual(["0.97", "1.04", "1.04"]);
  bound.detach();
  await frames(150);
  expect([root.getAttribute("style"), image.getAttribute("style")].map((v) => v || "")).toEqual(["", ""]);
  pointer(root, "pointerenter");
  await frames(100);
  expect(image.style.scale).toBe("");
});

test("a recipe enters on attach and exits with its parts", async () => {
  const { root, image } = card();
  const bound = recipe(
    { enter: { opacity: 0 }, parts: { image: { exit: { opacity: 0, timing: { duration: 0.2 } } } } },
    { select: (name) => `[data-part="${name}"]` },
  ).attach(root);
  expect(getComputedStyle(root).opacity).toBe("0");
  await frames(400);
  const gone = bound.exit();
  await frames(100);
  expect(root.isConnected).toBe(true);
  await frames(250);
  await gone;
  expect([root.isConnected, image.style.opacity]).toEqual([false, ""]);
});

test("createMotion gives its own defaults", () => {
  const motion = createMotion({ duration: 2, ease: [0, 0, 1, 1] });
  expect(motion.animate(0, 1).duration).toBe(2);
  expect(motion.animate(0, 1, { duration: 1 }).duration).toBe(1);
  expect(motion.animate(0, 1, { duration: 1, bounce: 0 }).duration).toBeGreaterThan(1.2);
  expect(animate(0, 1).duration).toBe(0.6);
  const el = box();
  motion.enter(el, { opacity: 0 });
  expect(el.getAnimations()[0]!.effect!.getTiming().duration).toBe(2000);
});

const styled = (el: Element) => el.getAttribute("style") || "";
const keep = { duration: 0.05, remove: false } as const;

test("exiting twice keeps the real rest", async () => {
  const el = box();
  await exit(el, { opacity: 0 }, keep);
  await exit(el, { opacity: 0 }, keep);
  await enter(el, { opacity: 0 }, quick).finished;
  await frames(80);
  expect(styled(el)).toBe("");

  const slow = box();
  let early = false;
  void exit(slow, { opacity: 0 }, { duration: 0.4 }).then(() => (early = slow.isConnected));
  await frames(150);
  void exit(slow, { opacity: 0 }, { duration: 0.4 });
  await frames(30);
  expect(early).toBe(false);
  enter(slow, { opacity: 0 }, quick);
  await frames(200);
  expect([slow.isConnected, styled(slow)]).toEqual([true, ""]);
});

test("an interrupted reopen stays visible", async () => {
  const el = box();
  await exit(el, { opacity: 0 }, keep);
  enter(el, { opacity: 0 }, { duration: 0.3 });
  await frames(80);
  void exit(el, { opacity: 0 }, { duration: 0.3, remove: false });
  await frames(80);
  await enter(el, { opacity: 0 }, quick).finished;
  await frames(80);
  expect(styled(el)).toBe("");
});

test("layers are re-read when an exit is taken back", async () => {
  const left = box();
  hover(left, { scale: 1.2 }, quick);
  pointer(left, "pointerenter");
  await frames(100);
  void exit(left, { opacity: 0 }, { duration: 0.3 });
  pointer(left, "pointerleave");
  await frames(60);
  enter(left, { opacity: 0 }, quick);
  await frames(200);
  expect(styled(left)).toBe("");

  const come = box();
  hover(come, { scale: 1.2 }, quick);
  void exit(come, { opacity: 0 }, { duration: 0.3 });
  await frames(60);
  pointer(come, "pointerenter");
  enter(come, { opacity: 0 }, quick);
  await frames(200);
  expect(come.style.scale).toBe("1.2");
});

test("exit and enter around hover keep the rest", async () => {
  const el = box();
  hover(el, { scale: 1.2 }, { duration: 0.3 });
  pointer(el, "pointerenter");
  await frames(400);
  pointer(el, "pointerleave");
  await frames(80);
  await exit(el, { scale: 0.5 }, keep);
  await enter(el, { scale: 0.5 }, quick).finished;
  await frames(100);
  expect(styled(el)).toBe("");
  pointer(el, "pointerenter");
  await enter(el, { scale: 0.5 }, quick).finished;
  await frames(400);
  expect(el.style.scale).toBe("1.2");
});

test("hover during an enter leaves nothing behind", async () => {
  const el = box();
  hover(el, { y: -4 }, quick);
  enter(el, { opacity: 0, y: 16 }, { duration: 0.3 });
  await frames(80);
  pointer(el, "pointerenter");
  await frames(100);
  pointer(el, "pointerleave");
  await frames(400);
  expect(styled(el)).toBe("");
});

test("direct animate results survive a hover", async () => {
  const fading = box();
  hover(fading, { opacity: 0.9 }, quick);
  animate(fading, { opacity: 0.5 }, { duration: 0.3 });
  await frames(60);
  pointer(fading, "pointerenter");
  await frames(100);
  pointer(fading, "pointerleave");
  await frames(200);
  expect(fading.style.opacity).toBe("0.5");

  const moved = box();
  hover(moved, { x: 10 }, quick);
  pointer(moved, "pointerenter");
  await frames(100);
  animate(moved, { y: 100 }, quick);
  await frames(100);
  pointer(moved, "pointerleave");
  await frames(200);
  expect(getComputedStyle(moved).translate).toBe("0px 100px");
});

test("a refused exit leaves hover working", async () => {
  const el = box();
  hover(el, { scale: 1.2 }, quick);
  expect(() => exit(el, { opacity: 0 }, { duration: NaN })).toThrow(TypeError);
  pointer(el, "pointerenter");
  await frames(100);
  expect(el.style.scale).toBe("1.2");
});

test("press ends even when a child stops pointerup", async () => {
  const el = box();
  const child = el.appendChild(document.createElement("div"));
  child.addEventListener("pointerup", (event) => event.stopPropagation());
  press(el, { scale: 0.9 }, quick);
  pointer(el, "pointerdown");
  await frames(100);
  child.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
  await frames(100);
  expect(styled(el)).toBe("");
});

test("a removed element can come back", async () => {
  const el = box();
  await exit(el, { opacity: 0 }, quick);
  document.body.appendChild(el);
  await enter(el, { opacity: 0 }, quick).finished;
  await frames(80);
  expect([styled(el), getComputedStyle(el).opacity]).toEqual(["", "1"]);
});

test("a recipe exit can be taken back and survives a taken part", async () => {
  const look = { parts: { image: { exit: { opacity: 0, timing: { duration: 0.2 } } } }, exit: { opacity: 0, timing: quick } };
  const first = card();
  const bound = recipe(look).attach(first.root);
  void bound.exit();
  await frames(80);
  bound.enter();
  await frames(900);
  expect([first.root.isConnected, styled(first.root), styled(first.image)]).toEqual([true, "", ""]);

  const second = card();
  const gone = recipe(look).attach(second.root).exit();
  await frames(60);
  animate(second.image, { opacity: 0.3 }, quick);
  await frames(300);
  await gone;
  expect(second.root.isConnected).toBe(false);
});

const mount = (css: string, parent: Element = document.body) => {
  const el = parent.appendChild(document.createElement("div"));
  el.style.cssText = css;
  return el;
};
const rectOf = (el: Element) => {
  const { x, y, width, height } = el.getBoundingClientRect();
  return [x, y, width, height].map(Math.round);
};

test("reordering starts from the old places and ends clean", async () => {
  const list = mount("display:flex;flex-direction:column;width:100px");
  const items = [1, 2, 3].map(() => mount("height:40px", list));
  const before = items.map(rectOf);
  const c = layout(list, () => list.prepend(items[2]!), quick);
  c.pause();
  c.time = 0;
  expect(items.map(rectOf)).toEqual(before);
  c.play();
  await frames(150);
  await expect(c.finished).resolves.toBe("finished");
  expect(rectOf(items[2]!)).toEqual(before[0]);
  expect(items.map((el) => [el.getAnimations().length, el.style.cssText])).toEqual(
    items.map(() => [0, "height: 40px;"]),
  );
  list.remove();
});

test("a resize keeps corners and marked content in shape", () => {
  const card = mount("width:100px;height:100px;border-radius:10px");
  const badge = mount("width:20px;height:20px", card);
  badge.dataset.layout = "badge";
  const c = layout(card, () => (card.style.width = "200px"), linear);
  c.pause();
  c.time = 0;
  expect(rectOf(card)[2]).toBe(100);
  expect(getComputedStyle(card).borderTopLeftRadius).toBe("20px 10px");
  c.time = 0.5;
  expect(rectOf(card)[2]).toBe(150);
  expect(rectOf(badge).slice(2)).toEqual([20, 20]);
  card.remove();
});

test("a shared name glides from the old element", () => {
  const nav = mount("display:flex;width:300px");
  const tabs = [80, 140].map((width) => mount(`width:${width}px;height:20px`, nav));
  const line = mount("height:2px;width:100%", tabs[0]!);
  line.dataset.layout = "line";
  const before = rectOf(line);
  line.remove();
  tabs[0]!.appendChild(line);
  const next = document.createElement("div");
  next.style.cssText = "height:2px;width:100%";
  next.dataset.layout = "line";
  const c = layout(nav, () => {
    line.remove();
    tabs[1]!.appendChild(next);
  }, linear);
  c.pause();
  c.time = 0;
  expect(rectOf(next)).toEqual(before);
  nav.remove();
});

test("a second call carries on from where it was", () => {
  const stage = mount("position:relative;width:600px;height:100px");
  const dot = mount("position:absolute;left:0;width:20px;height:20px", stage);
  const start = rectOf(dot)[0]!;
  const soft = spring({ duration: 1 });
  const a = layout(stage, () => (dot.style.left = "500px"), soft);
  a.pause();
  a.time = 0.2;
  const before = rectOf(dot);
  const b = layout(stage, () => (dot.style.left = "0px"), soft);
  b.pause();
  b.time = 0;
  expect(before[0]! - start).toBeGreaterThan(100);
  expect(rectOf(dot)).toEqual(before);
  b.time = 0.016;
  expect(rectOf(dot)[0]).toBeGreaterThan(before[0]!);
  expect(dot.getAnimations()).toHaveLength(1);
  stage.remove();
});

test("own transform and scale are left alone", async () => {
  const stage = mount("position:relative;width:600px;height:100px");
  const dot = mount("position:absolute;left:0;width:20px;height:20px;transform:rotate(10deg);scale:1.1", stage);
  const c = layout(stage, () => (dot.style.left = "100px"), quick);
  const frame = (dot.getAnimations()[0]!.effect as KeyframeEffect).getKeyframes().at(-1)!;
  expect(String(frame.transform)).toContain("matrix");
  expect([frame.translate, frame.scale]).toEqual([undefined, undefined]);
  await frames(150);
  await c.finished;
  expect([dot.style.transform, dot.style.scale]).toEqual(["rotate(10deg)", "1.1"]);
  stage.remove();
});

test("layout edge cases", () => {
  const list = mount("width:100px");
  const item = mount("height:40px", list);
  const gone = mount("height:40px", list);
  mount("display:none", list);
  layout(list, () => {});
  expect(list.getAnimations({ subtree: true })).toHaveLength(0);
  expect(() => layout(list, () => gone.remove())).not.toThrow();
  expect(() =>
    layout(list, () => {
      throw new Error("no");
    }),
  ).toThrow("no");
  expect(() => layout(null as never, () => {})).toThrow(TypeError);
  const spy = vi.spyOn(window, "matchMedia").mockReturnValue({ matches: true } as MediaQueryList);
  layout(list, () => (item.style.height = "80px"));
  expect(list.getAnimations({ subtree: true })).toHaveLength(0);
  spy.mockRestore();
  list.remove();
});

test("a scrolled page gives the same start", () => {
  const spacer = mount("height:3000px");
  const list = mount("display:flex;flex-direction:column;width:100px");
  const items = [1, 2].map(() => mount("height:40px", list));
  window.scrollTo(0, 500);
  const before = items.map(rectOf);
  const c = layout(list, () => list.prepend(items[1]!), linear);
  c.pause();
  c.time = 0;
  expect(items.map(rectOf)).toEqual(before);
  window.scrollTo(0, 0);
  list.remove();
  spacer.remove();
});

const near = (actual: number[], expected: number[]) =>
  actual.forEach((value, i) => expect(Math.abs(value - expected[i]!)).toBeLessThanOrEqual(1));

const startsInPlace = (element: Element, root: Element, change: () => void) => {
  const before = rectOf(element);
  const c = layout(root, change, linear);
  c.pause();
  c.time = 0;
  near(rectOf(element), before);
  c.cancel();
};

const stageWith = (css: string, inner = "") => {
  const stage = mount(`position:relative;width:600px;height:300px;${inner}`);
  const dot = mount(`position:absolute;left:0;top:50px;width:100px;height:40px;${css}`, stage);
  return { stage, dot };
};

test("a stopped layout animation can still be replaced", async () => {
  const { stage, dot } = stageWith("");
  const a = layout(stage, () => (dot.style.left = "400px"), linear);
  a.time = 0.5;
  a.stop();
  const b = layout(stage, () => (dot.style.left = "100px"), quick);
  await frames(150);
  await b.finished;
  expect(Math.round(dot.getBoundingClientRect().x - stage.getBoundingClientRect().x)).toBe(100);
  expect(dot.getAnimations()).toHaveLength(0);
  stage.remove();
});

test("own scale, rotate and transform do not shift the start", () => {
  for (const css of ["scale:1.5", "rotate:20deg", "transform:scale(1.5)", "transform:rotate(20deg)", "transform:translate(-50%,-50%)"]) {
    const moved = stageWith(css);
    startsInPlace(moved.dot, moved.stage, () => (moved.dot.style.left = "300px"));
    moved.stage.remove();
    const sized = stageWith(css);
    startsInPlace(sized.dot, sized.stage, () => (sized.dot.style.width = "300px"));
    sized.stage.remove();
  }
});

test("scaled ancestors do not shift the start", () => {
  const whole = stageWith("", "transform:scale(0.5)");
  startsInPlace(whole.dot, whole.stage, () => (whole.dot.style.left = "400px"));
  whole.stage.remove();
  const nested = stageWith("scale:1.2");
  const child = mount("position:absolute;left:0;width:20px;height:20px", nested.dot);
  child.dataset.layout = "child";
  startsInPlace(child, nested.stage, () => (child.style.left = "60px"));
  nested.stage.remove();
});

test("an inner layout during an outer one stays in place", () => {
  const card = mount("position:relative;width:100px;height:100px");
  const inner = mount("width:80px;height:40px", card);
  inner.dataset.layout = "inner";
  const item = mount("width:10px;height:10px;margin-left:0", inner);
  item.dataset.layout = "item";
  const outer = layout(card, () => (card.style.width = "400px"), linear);
  outer.pause();
  outer.time = 0.2;
  startsInPlace(item, inner, () => (item.style.marginLeft = "30px"));
  card.remove();
});

test("repeated names do not pull elements together", () => {
  const list = mount("width:100px");
  for (let i = 0; i < 3; i++) mount("height:40px", list).dataset.layout = "title";
  layout(list, () => {});
  expect(list.getAnimations({ subtree: true })).toHaveLength(0);
  list.remove();
});

test("stagger keeps marked content in shape", () => {
  const card = mount("width:100px;height:100px");
  const badge = mount("width:20px;height:20px", card);
  badge.dataset.layout = "badge";
  const c = layout(card, () => (card.style.width = "400px"), { ...linear, delay: (i) => i * 0.3 });
  c.pause();
  for (const time of [0, 0.3, 0.8, 1.1]) {
    c.time = time;
    expect(rectOf(badge)[2]).toBe(20);
  }
  c.cancel();
  card.remove();
});

test("reverse holds the old place", async () => {
  const { stage, dot } = stageWith("");
  const before = rectOf(dot);
  const c = layout(stage, () => (dot.style.left = "400px"), { duration: 0.1 });
  c.time = 0.05;
  c.reverse();
  await frames(250);
  await expect(c.finished).resolves.toBe("finished");
  near(rectOf(dot), before);
  c.cancel();
  near(rectOf(dot), [before[0]! + 400, before[1]!, 100, 40]);
  stage.remove();
});

test("inline elements are left alone", () => {
  const row = mount("width:200px");
  const text = row.appendChild(document.createElement("span"));
  text.textContent = "text";
  text.dataset.layout = "text";
  layout(row, () => (row.style.paddingTop = "40px"), linear);
  expect(text.getAnimations()).toHaveLength(0);
  row.remove();
});

test("fixed elements ignore a change of page scroll", () => {
  const spacer = mount("height:3000px");
  const root = mount("");
  const header = mount("position:fixed;top:0;left:0;width:100px;height:20px", root);
  window.scrollTo(0, 3000);
  layout(root, () => (spacer.style.height = "100px"), linear);
  expect(header.getAnimations()).toHaveLength(0);
  window.scrollTo(0, 0);
  spacer.remove();
  root.remove();
});

test("bad delay is refused before the change, reduced can be ignored", () => {
  const { stage, dot } = stageWith("");
  expect(() => layout(stage, () => (dot.style.left = "50px"), { delay: NaN })).toThrow(TypeError);
  expect(dot.style.left).toBe("0px");
  const spy = vi.spyOn(window, "matchMedia").mockReturnValue({ matches: true } as MediaQueryList);
  layout(stage, () => (dot.style.left = "50px"), { reduced: "ignore" });
  expect(dot.getAnimations()).toHaveLength(1);
  spy.mockRestore();
  stage.remove();
});

const screen = () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  return {
    host,
    draw: (node: ReactNode) => flushSync(() => root.render(node)),
    close: () => {
      flushSync(() => root.unmount());
      host.remove();
    },
  };
};
const all = (host: Element, selector: string) => [...host.querySelectorAll<HTMLElement>(selector)];
const panel = (key: string, more: Record<string, unknown> = {}) =>
  h(m.div, { key, id: key, enter: { opacity: 0 }, exit: { opacity: 0 }, timing: { duration: 0.1 }, ...more }, key);

test("react: enter before first paint, inline objects do not replay it", async () => {
  const view = screen();
  view.draw(panel("a"));
  const el = view.host.firstElementChild as HTMLElement;
  expect(getComputedStyle(el).opacity).toBe("0");
  await frames(200);
  view.draw(panel("a"));
  expect(el.getAnimations()).toHaveLength(0);
  expect(getComputedStyle(el).opacity).toBe("1");
  view.close();
});

test("react: a removed child stays until its exit ends", async () => {
  const view = screen();
  let done = 0;
  const draw = (keys: string[]) =>
    view.draw(h(Presence, { onExitComplete: () => done++ }, keys.map((key) => panel(key))));
  draw(["a", "b"]);
  await frames(200);
  draw(["b"]);
  expect(all(view.host, "div").map((el) => el.id)).toEqual(["a", "b"]);
  await frames(300);
  expect(all(view.host, "div").map((el) => el.id)).toEqual(["b"]);
  expect(done).toBe(1);
  view.close();
});

test("react: a key that comes back ends present and clean", async () => {
  const view = screen();
  const draw = (open: boolean) => view.draw(h(Presence, null, open ? panel("a") : null));
  draw(true);
  await frames(200);
  for (let i = 0; i < 3; i++) {
    draw(false);
    await frames(30);
    draw(true);
    await frames(30);
  }
  await frames(300);
  expect(all(view.host, "#a").map((el) => el.getAttribute("style") || "")).toEqual([""]);
  view.close();
});

test("react: no exit means gone at once, and unmount mid-exit is quiet", async () => {
  const view = screen();
  view.draw(h(Presence, null, h("p", { key: "p" }, "x")));
  view.draw(h(Presence, null));
  await frames(30);
  expect(view.host.textContent).toBe("");
  view.draw(h(Presence, null, panel("a")));
  view.draw(h(Presence, null));
  expect(() => view.close()).not.toThrow();
});

test("react: wait holds the newcomer, popLayout frees the space", async () => {
  const view = screen();
  const draw = (mode: "wait" | "popLayout", key: string) =>
    view.draw(h("section", { style: { position: "relative" } }, h(Presence, { mode }, panel(key, { style: { height: 40 } }))));
  draw("wait", "a");
  draw("wait", "b");
  expect(all(view.host, "div").map((el) => el.id)).toEqual(["a"]);
  await frames(300);
  expect(all(view.host, "div").map((el) => el.id)).toEqual(["b"]);
  draw("popLayout", "c");
  const [gone, come] = all(view.host, "div");
  expect([getComputedStyle(gone!).position, come!.offsetTop]).toEqual(["absolute", 0]);
  view.close();
});

test("react: initial false skips the first enter only", () => {
  const view = screen();
  const draw = (keys: string[]) => view.draw(h(Presence, { initial: false }, keys.map((key) => panel(key))));
  draw(["a"]);
  draw(["a", "b"]);
  const [a, b] = all(view.host, "div");
  expect([a!.getAnimations().length, b!.getAnimations().length]).toEqual([0, 1]);
  view.close();
});

test("react: StrictMode enters once and press leaves no trace", async () => {
  const view = screen();
  view.draw(h(StrictMode, null, panel("a", { press: { scale: 0.9 } })));
  const el = view.host.firstElementChild as HTMLElement;
  expect(el.getAnimations()).toHaveLength(1);
  await frames(200);
  pointer(el, "pointerdown");
  await frames(200);
  expect(el.style.scale).toBe("0.9");
  pointer(window, "pointerup");
  await frames(200);
  expect(el.getAttribute("style") || "").toBe("");
  view.close();
});

test("react: usePresence decides when to leave", async () => {
  const view = screen();
  let release!: () => void;
  function Held() {
    const [present, safeToRemove] = usePresence();
    if (!present) release = safeToRemove!;
    return h("p", null, present ? "here" : "leaving");
  }
  view.draw(h(Presence, null, h(Held, { key: "h" })));
  view.draw(h(Presence, null));
  await frames(30);
  expect(view.host.textContent).toBe("leaving");
  flushSync(() => release());
  expect(view.host.textContent).toBe("");
  view.close();
});

test("react: layout elements glide, shared name too", () => {
  const view = screen();
  const draw = (order: string[], at: number) =>
    view.draw(
      h(
        LayoutGroup,
        null,
        h(
          "div",
          { style: { display: "flex", flexDirection: "column", width: 100 } },
          order.map((id, i) =>
            h(m.div, { key: id, id, layout: true, timing: linear, style: { height: 40 } }, i === at ? h(m.div, { layout: "mark", timing: linear, style: { height: 4 } }) : null),
          ),
        ),
      ),
    );
  draw(["a", "b"], 0);
  const b = view.host.querySelector("#b")!;
  const before = rectOf(b);
  draw(["b", "a"], 1);
  return Promise.resolve().then(async () => {
    const animation = b.getAnimations()[0]!;
    animation.pause();
    animation.currentTime = 0;
    near(rectOf(b), before);
    animation.finish();
    await frames(50);
    draw(["b", "a"], 0);
    await Promise.resolve();
    expect(view.host.querySelector('[data-layout="mark"]')!.getAnimations()).toHaveLength(1);
    view.close();
  });
});

test("react: server markup hydrates without an enter", async () => {
  const host = document.body.appendChild(document.createElement("div"));
  host.innerHTML = renderToString(panel("a", { layout: "x" }));
  expect(host.firstElementChild!.getAttribute("data-layout")).toBe("x");
  const root = hydrateRoot(host, panel("a", { layout: "x" }));
  await frames(100);
  expect(host.firstElementChild!.getAnimations()).toHaveLength(0);
  root.unmount();
  host.remove();
});

const ids = (host: Element) => all(host, "[id]").map((el) => el.id);
const boxed = (key: string, more: Record<string, unknown> = {}) =>
  panel(key, { layout: true, style: { height: 40 }, ...more });
const column = (...children: ReactNode[]) =>
  h("section", { style: { position: "relative", width: 200 } }, ...children);

test("react: an abandoned render adds nothing", async () => {
  const view = screen();
  const never = new Promise<void>(() => {});
  function Waits(): ReactNode {
    throw never;
  }
  let change!: (keys: string[]) => void;
  let bump!: () => void;
  function App() {
    const [keys, setKeys] = useState(["a"]);
    const [count, setCount] = useState(0);
    change = setKeys;
    bump = () => setCount((n) => n + 1);
    return h(
      Suspense,
      { fallback: h("p", { id: "fallback" }) },
      h("b", null, count),
      h(Presence, null, keys.map((key) => (key === "a" ? panel(key) : h(Waits, { key })))),
    );
  }
  view.draw(h(App));
  startTransition(() => change(["a", "b"]));
  await frames(50);
  flushSync(() => bump());
  await frames(100);
  expect(ids(view.host)).toEqual(["a"]);
  view.close();
});

test("react: a changed prop keeps the active hover", async () => {
  const view = screen();
  const draw = (scale: number) => view.draw(panel("a", { hover: { scale }, enter: undefined }));
  draw(1.1);
  const el = view.host.firstElementChild as HTMLElement;
  pointer(el, "pointerenter");
  await frames(200);
  draw(1.2);
  await frames(200);
  expect(el.style.scale).toBe("1.2");
  view.close();
});

test("react: siblings glide when an exit ends", async () => {
  const view = screen();
  const draw = (keys: string[]) =>
    view.draw(column(h(Presence, null, keys.map((key) => boxed(key, { timing: { duration: 0.3 } })))));
  draw(["a", "b"]);
  await frames(450);
  draw(["b"]);
  const b = view.host.querySelector<HTMLElement>("#b")!;
  let moving = 0;
  for (let i = 0; i < 40; i++) {
    await frames(10);
    moving = Math.max(moving, b.getAnimations().filter((a) => a.playState === "running").length);
  }
  expect([ids(view.host), moving > 0]).toEqual([["b"], true]);
  view.close();
});

test("react: each element keeps its own layout timing", async () => {
  const view = screen();
  const draw = (top: number) =>
    view.draw(
      h(
        LayoutGroup,
        { timing: { duration: 2 } },
        h("div", { style: { paddingTop: top } }, [
          h(m.div, { key: "a", id: "a", layout: true, timing: { duration: 1 }, style: { height: 10 } }),
          h(m.div, { key: "b", id: "b", layout: true, style: { height: 10 } }),
        ]),
      ),
    );
  draw(0);
  draw(100);
  await Promise.resolve();
  const left = (id: string) => {
    const el = view.host.querySelector(`#${id}`)!;
    const animation = el.getAnimations()[0]!;
    animation.pause();
    animation.currentTime = 1000;
    return el.getBoundingClientRect().top - view.host.getBoundingClientRect().top;
  };
  const [a, b] = [left("a"), left("b")];
  expect(Math.abs(a - 100)).toBeLessThan(1);
  expect(Math.abs(b - 110)).toBeGreaterThan(1);
  view.close();
});

test("react: re-renders do not restart a glide", async () => {
  const view = screen();
  const draw = (left: number, noise: number) =>
    view.draw(
      h("div", { style: { paddingLeft: left } },
        h(m.div, { layout: true, title: `${noise}`, timing: { duration: 0.4, ease: [0.65, 0, 0.35, 1] }, style: { width: 10, height: 10 } })),
    );
  draw(0, 0);
  draw(200, 1);
  const el = view.host.firstElementChild!.firstElementChild!;
  for (let i = 2; i < 14; i++) {
    await frames(50);
    draw(200, i);
  }
  await frames(100);
  expect(el.getBoundingClientRect().x - view.host.getBoundingClientRect().x).toBeCloseTo(200, 0);
  view.close();
});

test("react: popLayout gives the styles back and keeps sizes exact", async () => {
  const view = screen();
  const draw = (style: object | null) =>
    view.draw(column(h(Presence, { mode: "popLayout" }, style ? panel("a", { style }) : null)));
  draw({ height: 40, marginTop: 20, width: 105.5 });
  await frames(150);
  draw(null);
  const el = view.host.querySelector<HTMLElement>("#a")!;
  expect(el.getBoundingClientRect().width).toBeCloseTo(105.5, 2);
  draw({ height: 80, marginTop: 20, width: 105.5 });
  expect([el.style.height, el.style.marginTop, el.style.position]).toEqual(["80px", "20px", ""]);
  view.close();
});

test("react: popLayout leaves fixed and placed elements where they are", async () => {
  const view = screen();
  const draw = (open: boolean) =>
    view.draw(
      h("div", null, [
        h("section", { key: "g", style: { position: "relative", display: "grid", gridTemplateColumns: "100px 100px" } },
          h(Presence, { mode: "popLayout" }, open ? panel("g", { style: { gridColumn: 2 } }) : null)),
        h(Presence, { key: "f", mode: "popLayout" }, open ? panel("f", { style: { position: "fixed", top: 10, left: 0 } }) : null),
      ]),
    );
  draw(true);
  await frames(150);
  const [g, f] = ["g", "f"].map((id) => view.host.querySelector<HTMLElement>(`#${id}`)!);
  const before = [rectOf(g!), rectOf(f!)];
  draw(false);
  near(rectOf(g!), before[0]!);
  near(rectOf(f!), before[1]!);
  view.close();
});

test("react: popLayout frees every element of a fragment", async () => {
  const view = screen();
  const draw = (open: boolean) =>
    view.draw(
      column(
        h(Presence, { mode: "popLayout" }, open ? h(Fragment, { key: "f" }, panel("one"), panel("two")) : null),
        h("p", { id: "after" }),
      ),
    );
  draw(true);
  await frames(150);
  draw(false);
  expect(getComputedStyle(view.host.querySelector("#two")!).position).toBe("absolute");
  view.close();
});

test("react: wait keeps a returning key", async () => {
  const view = screen();
  const draw = (keys: string[]) =>
    view.draw(h(Presence, { mode: "wait" }, keys.map((key) => panel(key, { timing: { duration: 0.3 } }))));
  draw(["a", "b"]);
  await frames(400);
  const a = view.host.querySelector("#a");
  draw(["b"]);
  await frames(60);
  draw(["a"]);
  await frames(500);
  expect([ids(view.host), view.host.querySelector("#a") === a]).toEqual([["a"], true]);
  view.close();
});

test("react: usePresence tickets cannot strand or cut an exit", async () => {
  const view = screen();
  let release: (() => void) | null = null;
  let drop!: () => void;
  function Held() {
    const [present, safeToRemove] = usePresence();
    if (!present) release = safeToRemove;
    return h("p", null, "held");
  }
  function Box() {
    const [shown, setShown] = useState(true);
    drop = () => setShown(false);
    return shown ? h(Held) : null;
  }
  view.draw(h(Presence, null, h(Box, { key: "b" })));
  view.draw(h(Presence, null));
  flushSync(() => drop());
  await frames(50);
  expect(view.host.textContent).toBe("");

  view.draw(h(Presence, null, h(Held, { key: "h" })));
  view.draw(h(Presence, null));
  const stale = release!;
  view.draw(h(Presence, null, h(Held, { key: "h" })));
  flushSync(() => stale());
  view.draw(h(Presence, null));
  await frames(50);
  expect(view.host.textContent).toBe("held");
  view.close();
});

test("react: returning without an exit prop is still visible", async () => {
  const view = screen();
  const draw = (open: boolean, exit?: object) =>
    view.draw(h(Presence, null, open ? panel("a", { exit, enter: undefined, timing: { duration: 0.3 } }) : null));
  draw(true, { opacity: 0 });
  draw(false);
  await frames(100);
  draw(true, undefined);
  await frames(500);
  expect(view.host.querySelector<HTMLElement>("#a")!.getAttribute("style") || "").toBe("");
  view.close();
});

test("react: nothing is reported after unmount", async () => {
  const view = screen();
  let done = 0;
  const props = { onExitComplete: () => done++ };
  view.draw(h(Presence, props, panel("a")));
  view.draw(h(Presence, props));
  view.close();
  await frames(300);
  expect(done).toBe(0);
});

test("react: a nested presence exits with its parent", async () => {
  const view = screen();
  const draw = (open: boolean) =>
    view.draw(h(Presence, null, open ? h("div", { key: "outer", id: "outer" }, h(Presence, null, panel("inner", { timing: { duration: 0.3 } }))) : null));
  draw(true);
  await frames(400);
  draw(false);
  await frames(100);
  expect(ids(view.host)).toEqual(["outer", "inner"]);
  await frames(500);
  expect(ids(view.host)).toEqual([]);
  view.close();
});

test("react: a shared mark rides along when content above it changes", async () => {
  const view = screen();
  const draw = (above: number) =>
    view.draw(
      h("div", null, [
        h("div", { key: "space", style: { height: above } }),
        h("button", { key: "tab", style: { display: "block", width: 100 } },
          h(m.span, { layout: "mark", timing: linear, style: { display: "block", height: 2 } })),
        h(m.div, { key: "row", layout: true, style: { height: above / 2 } }),
      ]),
    );
  draw(80);
  draw(20);
  await Promise.resolve();
  expect(view.host.querySelector('[data-layout="mark"]')!.getAnimations()).toHaveLength(0);
  view.close();
});

const sized = (css: string, parent: Element = document.body) => {
  const el = parent.appendChild(document.createElement("div"));
  el.style.cssText = css;
  return el;
};
const scroller = () => {
  const container = sized("position:relative;height:100px;width:100px;overflow:auto");
  sized("height:200px", container);
  const target = sized("height:50px", container);
  sized("height:250px", container);
  return { container, target };
};

test("scroll: progress of a container and of a target in it", async () => {
  const { container, target } = scroller();
  const whole: number[] = [];
  const part: number[] = [];
  const stops = [
    scroll((p) => whole.push(p), { container }),
    scroll((p) => part.push(p), { container, target }),
  ];
  expect([whole.at(-1), part.at(-1)]).toEqual([0, 0]);
  container.scrollTop = 175;
  await frames(100);
  expect(whole.at(-1)).toBeCloseTo(175 / 400, 2);
  expect(part.at(-1)).toBeCloseTo(0.5, 2);
  stops.forEach((stop) => stop());
  const count = whole.length;
  container.scrollTop = 0;
  await frames(100);
  expect(whole).toHaveLength(count);
  container.remove();
});

test("scroll: drives controls", async () => {
  const { container } = scroller();
  const el = sized("width:10px;height:10px");
  const controls = animate(el, { opacity: [0, 1] }, linear);
  const stop = scroll(controls, { container });
  container.scrollTop = 200;
  await frames(100);
  expect(Number(getComputedStyle(el).opacity)).toBeCloseTo(0.5, 2);
  stop();
  controls.cancel();
  el.remove();
  container.remove();
});

test("scroll: inView reports entering and leaving", async () => {
  const { container, target } = scroller();
  const seen: string[] = [];
  const stop = inView(target, () => {
    seen.push("in");
    return () => seen.push("out");
  }, { root: container });
  await frames(100);
  expect(seen).toEqual([]);
  container.scrollTop = 160;
  await frames(100);
  container.scrollTop = 0;
  await frames(100);
  expect(seen).toEqual(["in", "out"]);
  stop();
  container.remove();
});

test("scroll: scrollTo arrives, and lets go when touched", async () => {
  const { container } = scroller();
  expect(await scrollTo(300, { container, duration: 0.15 }).finished).toBe("finished");
  expect(container.scrollTop).toBe(300);
  const back = scrollTo(0, { container, duration: 1 });
  await frames(100);
  window.dispatchEvent(new WheelEvent("wheel"));
  expect(await back.finished).toBe("cancelled");
  const where = container.scrollTop;
  await frames(100);
  expect([container.scrollTop, where > 0]).toEqual([where, true]);
  container.remove();
});

const site = () => {
  const root = sized("width:400px");
  const home = () => (void (root.innerHTML = '<div data-carry="poster" style="width:40px;height:60px;background:red"></div>'));
  const film = () => void (root.innerHTML = '<p>film</p><div data-carry="poster" style="width:200px;height:300px;margin-left:100px;background:red"></div>');
  home();
  return { root, home, film };
};
const flyers = () => [...document.querySelectorAll<HTMLElement>("[data-flying]")];
const fast = { timing: { duration: 0.1 }, carryTiming: { duration: 0.3 } };

test("page: leaves, swaps, carries and arrives clean", async () => {
  const { root, film } = site();
  let opacityAtSwap = 1;
  const trip = transition(() => {
    opacityAtSwap = Number(getComputedStyle(root).opacity);
    film();
  }, { root: () => root, ...fast });
  expect(flyers()).toHaveLength(1);
  await frames(250);
  expect(opacityAtSwap).toBeLessThan(0.05);
  const goal = root.querySelector<HTMLElement>("[data-carry]")!;
  expect(goal.style.visibility).toBe("hidden");
  expect(await trip.finished).toBe("finished");
  expect([flyers().length, goal.style.visibility, root.getAttribute("style")]).toEqual([0, "", "width: 400px;"]);
  expect(getComputedStyle(root).opacity).toBe("1");
  root.remove();
});

test("page: the flyer lands on the destination", async () => {
  const { root, film } = site();
  transition(film, { root: () => root, ...fast, carryTiming: linear });
  await frames(250);
  const flyer = flyers()[0]!;
  for (const animation of flyer.getAnimations()) {
    animation.pause();
    animation.currentTime = 999.9;
  }
  near(rectOf(flyer), rectOf(root.querySelector("[data-carry]")!));
  flyers().forEach((each) => each.remove());
  root.remove();
});

test("page: a newer transition wins and takes over the flyer", async () => {
  const { root, film } = site();
  let first = 0;
  const one = transition(() => void first++, { root: () => root, ...fast });
  await frames(30);
  const flyer = flyers()[0];
  const two = transition(film, { root: () => root, ...fast });
  expect(flyers()).toEqual([flyer]);
  expect(await one.finished).toBe("cancelled");
  expect(await two.finished).toBe("finished");
  expect([first, flyers().length, root.textContent]).toEqual([0, 0, "film"]);
  root.remove();
});

test("page: a failing change restores the page", async () => {
  const { root } = site();
  const trip = transition(() => Promise.reject(new Error("no")), { root: () => root, ...fast });
  await expect(trip.finished).rejects.toThrow("no");
  expect([flyers().length, root.getAttribute("style"), root.querySelector<HTMLElement>("[data-carry]")!.style.visibility]).toEqual([0, "width: 400px;", ""]);
  root.remove();
});

test("page: skip runs the change now, cancel never does", async () => {
  const { root, film } = site();
  const skipped = transition(film, { root: () => root, ...fast });
  skipped.skip();
  expect(await skipped.finished).toBe("finished");
  expect([root.textContent, flyers().length, getComputedStyle(root).opacity]).toEqual(["film", 0, "1"]);
  let ran = 0;
  const dropped = transition(() => void ran++, { root: () => root, ...fast });
  dropped.cancel();
  expect(await dropped.finished).toBe("cancelled");
  await frames(200);
  expect([ran, flyers().length, getComputedStyle(root).opacity]).toEqual([0, 0, "1"]);
  root.remove();
});

test("page: carry names what flies", async () => {
  const root = sized("width:400px");
  root.innerHTML = '<div data-carry="a" style="height:20px"></div><div data-carry="b" style="height:20px"></div>';
  const trip = transition(() => {}, { root: () => root, carry: "b", ...fast });
  expect(flyers().map((each) => each.getAttribute("data-flying"))).toEqual(["b"]);
  await trip.finished;
  root.remove();
});

const shot = (root: Element) => [...root.querySelectorAll<HTMLElement>("[data-carry]")].map((each) => getComputedStyle(each).visibility);

test("page: a carried node that survives the change shows again", async () => {
  const { root } = site();
  const own = root.querySelector<HTMLElement>("[data-carry]")!;
  own.style.transition = "all .4s";
  const written = own.style.transition;
  const trip = transition(() => {}, { root: () => root, ...fast });
  expect(shot(root)).toEqual(["hidden"]);
  await frames(200);
  expect(shot(root)).toEqual(["hidden"]);
  await trip.finished;
  expect([shot(root), root.querySelector<HTMLElement>("[data-carry]")!.style.transition]).toEqual([["visible"], written]);
  root.remove();
});

test("page: flyers live outside body, so replacing it is safe", async () => {
  const { root, film } = site();
  const trip = transition(() => {
    expect(flyers()[0]!.parentElement).toBe(document.documentElement);
    film();
  }, { root: () => root, ...fast });
  expect(await trip.finished).toBe("finished");
  root.remove();
});

test("page: the root left behind by a newer transition is restored", async () => {
  const a = site();
  const b = site();
  transition(a.film, { root: () => a.root, ...fast });
  await frames(30);
  await transition(b.film, { root: () => b.root, ...fast }).finished;
  expect(getComputedStyle(a.root).opacity).toBe("1");
  a.root.remove();
  b.root.remove();
});

test("page: skip during the flight ends the enter too", async () => {
  const { root, film } = site();
  const trip = transition(film, { root: () => root, enter: { opacity: 0, y: 40 }, timing: { duration: 0.2 } });
  await frames(300);
  trip.skip();
  await trip.finished;
  const { opacity, translate } = getComputedStyle(root);
  expect([opacity, parseFloat(translate.split(" ")[1] ?? "0") || 0, root.getAnimations().length]).toEqual(["1", 0, 0]);
  root.remove();
});

test("page: a taken-over fading flyer stays where its opacity was", async () => {
  const { root } = site();
  const empty = () => void (root.innerHTML = "<p>x</p>");
  transition(empty, { root: () => root, timing: { duration: 0.4 } });
  await frames(650);
  const faded = Number(getComputedStyle(flyers()[0]!).opacity);
  expect(faded).toBeLessThan(0.9);
  const next = transition(() => {}, { root: () => root, ...fast });
  expect(Math.abs(Number(getComputedStyle(flyers()[0]!).opacity) - faded)).toBeLessThan(0.15);
  next.cancel();
  root.remove();
});

test("page: the flyer follows the page when it scrolls", async () => {
  const { root, film } = site();
  const tall = sized("height:3000px");
  transition(film, { root: () => root, ...fast, carryTiming: linear });
  await frames(250);
  const flyer = flyers()[0]!;
  window.scrollTo(0, 100);
  await frames(100);
  for (const animation of flyer.getAnimations()) {
    animation.pause();
    animation.currentTime = 999.9;
  }
  near(rectOf(flyer), rectOf(root.querySelector("[data-carry]")!));
  flyers().forEach((each) => each.remove());
  window.scrollTo(0, 0);
  tall.remove();
  root.remove();
});

test("page: change hears that it was superseded, unnamed flyers are dropped", async () => {
  const root = sized("width:400px");
  root.innerHTML = '<div data-carry="a" style="height:20px"></div><div data-carry="b" style="height:20px"></div>';
  let signal!: AbortSignal;
  transition((given) => {
    signal = given;
    return new Promise<void>(() => {});
  }, { root: () => root, ...fast });
  await frames(200);
  const next = transition(() => {}, { root: () => root, carry: "b", ...fast });
  expect([signal.aborted, flyers().map((each) => each.getAttribute("data-flying"))]).toEqual([true, ["b"]]);
  await next.finished;
  expect(shot(root)).toEqual(["visible", "visible"]);
  root.remove();
});

test("scroll: transforms on the target do not feed back, borders do not shift", async () => {
  const { container, target } = scroller();
  container.style.border = "20px solid";
  const seen: number[] = [];
  const stop = scroll((p) => {
    seen.push(p);
    target.style.translate = `0 ${p * 100}px`;
  }, { container, target });
  container.scrollTop = 175;
  await frames(100);
  container.dispatchEvent(new Event("scroll"));
  await frames(100);
  expect(seen.slice(-2)).toEqual([0.5, 0.5]);
  stop();
  container.remove();
});

test("scroll: content added later moves the progress", async () => {
  const { container } = scroller();
  const seen: number[] = [];
  const stop = scroll((p) => seen.push(p), { container });
  container.scrollTop = 200;
  await frames(100);
  sized("height:400px", container);
  await frames(100);
  expect(seen.at(-1)).toBeCloseTo(0.25, 2);
  stop();
  container.remove();
});

test("scroll: horizontal progress in right to left", async () => {
  const container = sized("position:relative;width:100px;height:40px;overflow:auto;white-space:nowrap;font-size:0");
  container.dir = "rtl";
  const make = (width: number) => sized(`display:inline-block;width:${width}px;height:10px`, container);
  make(200);
  const target = make(50);
  make(250);
  const whole: number[] = [];
  const part: number[] = [];
  const stops = [
    scroll((p) => whole.push(p), { container, axis: "x" }),
    scroll((p) => part.push(p), { container, axis: "x", target }),
  ];
  expect([whole.at(-1), part.at(-1)]).toEqual([0, 0]);
  container.scrollLeft = -175;
  await frames(100);
  expect(whole.at(-1)).toBeCloseTo(175 / 400, 2);
  expect(part.at(-1)).toBeCloseTo(0.5, 2);
  stops.forEach((stop) => stop());
  container.remove();
});

const node = (css = "width:50px;height:50px") => sized(css);
const lin = { duration: 1, ease: [0, 0, 1, 1] } as const;

test("debt: a section opening from no height glides", () => {
  const root = node("width:100px");
  sized("height:20px", root);
  const panel = sized("height:0px", root);
  layout(root, () => (panel.style.height = "80px"));
  expect(panel.getAnimations()).toHaveLength(1);
  root.remove();
});

test("debt: a delayed retarget keeps moving while it waits", async () => {
  const el = node();
  animate(el, { x: [0, 100] }, lin);
  await frames(200);
  const next = animate(el, { x: 0 }, { ...lin, delay: 0.3 });
  next.pause();
  const at = (time: number) => {
    next.time = time;
    return el.getBoundingClientRect().x;
  };
  expect(at(0.2) - at(0)).toBeGreaterThan(10);
  next.cancel();
  el.remove();
});

test("debt: a delayed layout interruption keeps moving too", async () => {
  const root = node("width:300px");
  const item = sized("width:20px;height:20px", root);
  layout(root, () => (item.style.marginLeft = "200px"), lin);
  await frames(200);
  const next = layout(root, () => (item.style.marginLeft = "0px"), { ...lin, delay: 0.3 });
  next.pause();
  next.time = 0;
  const start = item.getBoundingClientRect().x;
  next.time = 0.2;
  expect(item.getBoundingClientRect().x - start).toBeGreaterThan(20);
  root.remove();
});

test("debt: onUpdate runs for elements and for layout", async () => {
  const el = node();
  const seen: number[] = [];
  await animate(el, { opacity: [0, 1] }, { duration: 0.15, onUpdate: (p) => seen.push(p) }).finished;
  await frames(30);
  expect([seen.length > 2, seen.at(-1)]).toEqual([true, 1]);
  const root = node("width:300px");
  const item = sized("width:20px;height:20px", root);
  const moved: number[] = [];
  await layout(root, () => (item.style.marginLeft = "100px"), { duration: 0.15, onUpdate: (p) => moved.push(p) }).finished;
  await frames(30);
  expect([moved.length > 2, moved.at(-1)]).toEqual([true, 1]);
  el.remove();
  root.remove();
});

test("debt: hover over a list staggers", async () => {
  const list = [node(), node()];
  const stop = hover(list, { opacity: 0.5 }, { duration: 0.1, delay: (i: number) => i * 0.3 });
  for (const each of list) pointer(each, "pointerenter");
  await frames(200);
  expect(list.map((each) => getComputedStyle(each).opacity)).toEqual(["0.5", "1"]);
  stop();
  list.forEach((each) => each.remove());
});

test("debt: a bad hover timing is refused when bound", () => {
  const el = node();
  expect(() => hover(el, { opacity: 0.5 }, { duration: NaN })).toThrow(TypeError);
  expect(() => press(el, { opacity: 0.5 }, { delay: NaN })).toThrow(TypeError);
  el.remove();
});

test("debt: a second finger does not end the press", async () => {
  const el = node();
  const stop = press(el, { opacity: 0.5 }, { duration: 0 });
  const touch = (target: EventTarget, type: string, pointerId: number) =>
    target.dispatchEvent(new PointerEvent(type, { pointerId, isPrimary: pointerId === 1, button: 0, bubbles: true }));
  touch(el, "pointerdown", 1);
  await frames(30);
  touch(window, "pointerup", 2);
  await frames(30);
  expect(getComputedStyle(el).opacity).toBe("0.5");
  touch(window, "pointerup", 1);
  await frames(30);
  expect(getComputedStyle(el).opacity).toBe("1");
  stop();
  el.remove();
});

test("debt: a reversed enter stays where it started", async () => {
  const el = node();
  const controls = enter(el, { opacity: 0 }, { duration: 0.2 });
  await frames(100);
  controls.reverse();
  await frames(300);
  expect(getComputedStyle(el).opacity).toBe("0");
  el.remove();
});

test("debt: enter reversed at once, or after it ended, stays at the start look", async () => {
  const a = node();
  const b = node();
  const early = enter(a, { opacity: 0 }, { duration: 0.2 });
  early.reverse();
  const late = enter(b, { opacity: 0 }, { duration: 0.05 });
  await frames(200);
  late.reverse();
  await frames(300);
  expect([getComputedStyle(a).opacity, getComputedStyle(b).opacity]).toEqual(["0", "0"]);
  a.remove();
  b.remove();
});

test("debt: cancelling a shorthand keeps the longhands", () => {
  const el = node();
  el.style.paddingLeft = "30px";
  animate(el, { padding: "10px" }, lin).cancel();
  expect([el.style.paddingLeft, el.style.paddingTop]).toEqual(["30px", ""]);
  el.remove();
});

test("debt: a call's duration beats a stiff default", () => {
  const el = node();
  const stiff = createMotion({ stiffness: 100, damping: 20 });
  const controls = stiff.animate(el, { opacity: 0 }, { duration: 0.2 });
  expect(controls.duration).toBeLessThan(0.5);
  controls.cancel();
  el.remove();
});

test("debt: reverse before starting ends at the start, element and number", async () => {
  const el = node();
  const element = animate(el, { opacity: [0.2, 1] }, lin);
  const values: number[] = [];
  const number = animate(5, 10, { ...lin, onUpdate: (v) => values.push(v) });
  element.time = 0;
  number.time = 0;
  element.reverse();
  number.reverse();
  expect(await element.finished).toBe("finished");
  expect(await number.finished).toBe("finished");
  expect([element.time, number.time, getComputedStyle(el).opacity, values.at(-1)]).toEqual([0, 0, "0.2", 5]);
  el.remove();
});

test("debt: stop keeps the time", async () => {
  const el = node();
  const controls = animate(el, { opacity: [0, 1] }, lin);
  await frames(200);
  controls.stop();
  expect(controls.time).toBeGreaterThan(0.1);
  el.remove();
});

test("debt: an old finished control cannot take the property back", async () => {
  const el = node();
  const old = animate(el, { opacity: [0, 0.3] }, { duration: 0.05 });
  await frames(150);
  const next = animate(el, { opacity: 1 }, lin);
  old.play();
  old.time = 0;
  await frames(200);
  expect(next.time).toBeGreaterThan(0.1);
  next.cancel();
  el.remove();
});

test("debt: translate with x is refused", () => {
  const el = node();
  expect(() => animate(el, { translate: "10px", x: 5 })).toThrow(TypeError);
  el.remove();
});

test("debt: lineHeight glides from a pixel value", () => {
  const el = node("font-size:20px;line-height:20px;width:50px");
  const controls = animate(el, { lineHeight: 2 }, lin);
  controls.pause();
  controls.time = 0.5;
  expect(getComputedStyle(el).lineHeight).toBe("30px");
  controls.cancel();
  el.remove();
});

test("carry: a size never goes negative", async () => {
  const el = node("width:300px;height:10px");
  animate(el, { width: [300, 0] }, { ...lin, duration: 0.3 }).time = 0.28;
  const back = animate(el, { width: 300 }, { duration: 1 });
  back.pause();
  for (let t = 0; t < 0.3; t += 0.02) {
    back.time = t;
    expect(parseFloat(getComputedStyle(el).width)).toBeGreaterThanOrEqual(0);
    expect(parseFloat(getComputedStyle(el).width)).toBeLessThanOrEqual(300);
  }
  back.time = 0.1;
  const next = animate(el, { width: 200 });
  next.cancel();
  el.remove();
});

test("carry: a paused animation hands over no speed", async () => {
  const el = node();
  const first = animate(el, { x: [0, 1000] }, lin);
  first.pause();
  first.time = 0.5;
  const back = animate(el, { x: 0 }, lin);
  back.pause();
  back.time = 0.05;
  expect(el.getBoundingClientRect().x - 500).toBeLessThan(12);
  back.cancel();
  el.remove();
  const root = node("width:300px");
  const item = sized("width:20px;height:20px", root);
  const flight = layout(root, () => (item.style.marginLeft = "200px"), lin);
  flight.pause();
  flight.time = 0.4;
  const here = item.getBoundingClientRect().x;
  const next = layout(root, () => (item.style.marginLeft = "0px"), { ...lin, delay: 0.3 });
  next.pause();
  next.time = 0.2;
  expect(Math.abs(item.getBoundingClientRect().x - here)).toBeLessThan(3);
  root.remove();
});

test("carry: staggered layout coasting does not jump", async () => {
  const root = node("width:600px");
  const items = [0, 1, 2].map(() => sized("width:20px;height:20px", root));
  const place = (value: string) => () => items.forEach((each) => (each.style.marginLeft = value));
  const first = layout(root, place("400px"), lin);
  first.pause();
  await frames(30);
  first.play();
  first.time = 0.3;
  const next = layout(root, place("0px"), { ...lin, delay: (i: number) => 0.1 + i * 0.2 });
  next.pause();
  let previous = items.map((each) => each.getBoundingClientRect().x);
  for (let t = 0.01; t < 0.8; t += 0.01) {
    next.time = t;
    const now = items.map((each) => each.getBoundingClientRect().x);
    now.forEach((x, i) => expect(Math.abs(x - previous[i]!)).toBeLessThan(16));
    previous = now;
  }
  root.remove();
});

test("carry: coasting never writes one unit's numbers in another", () => {
  const el = node("width:200px;height:10px");
  const left = el.getBoundingClientRect().x;
  animate(el, { x: [0, 300] }, { ...lin, duration: 0.4 });
  const next = animate(el, { x: "100%" }, { ...lin, duration: 0.4, delay: 0.3 });
  next.pause();
  for (let t = 0; t <= 0.7; t += 0.05) {
    next.time = t;
    expect(el.getBoundingClientRect().x - left).toBeLessThanOrEqual(301);
  }
  next.cancel();
  el.remove();
});

test("zero: a collapsed namesake does not take the shared start", () => {
  const root = node("position:relative;width:400px;height:100px");
  const seen = sized("position:absolute;left:300px;width:20px;height:40px", root);
  seen.dataset.layout = "u";
  sized("width:20px;height:0px", root).dataset.layout = "u";
  layout(root, () => {
    root.replaceChildren();
    sized("position:absolute;left:0;width:20px;height:40px", root).dataset.layout = "u";
  }, lin);
  const made = root.firstElementChild as HTMLElement;
  const animation = made.getAnimations()[0]!;
  animation.pause();
  animation.currentTime = 0;
  near(rectOf(made).slice(2), [20, 40]);
  expect(made.getBoundingClientRect().x - root.getBoundingClientRect().x).toBeCloseTo(300, 0);
  root.remove();
});

test("zero: a child of a section opening from nothing keeps its height", () => {
  const root = node("width:100px");
  sized("height:20px", root);
  const panel = sized("height:0px;overflow:hidden", root);
  const child = sized("height:40px", panel);
  child.dataset.layout = "";
  const controls = layout(root, () => (panel.style.height = "80px"));
  controls.pause();
  for (let t = 0; t < 0.1; t += 0.002) {
    controls.time = t;
    expect(Math.abs(child.getBoundingClientRect().height - 40)).toBeLessThan(2);
  }
  root.remove();
});

test("update: quiet while paused, heard again on replay, reset on cancel", async () => {
  const el = node();
  let calls = 0;
  let last = -1;
  const controls = animate(el, { opacity: [0, 1] }, { duration: 0.2, onUpdate: (p) => (calls++, (last = p)) });
  controls.pause();
  await frames(400);
  const settled = calls;
  await frames(200);
  expect(calls).toBe(settled);
  controls.play();
  await controls.finished;
  await frames(200);
  const done = calls;
  controls.reverse();
  await frames(500);
  expect([calls > done, last]).toEqual([true, 0]);
  const other = animate(el, { opacity: 0 }, { duration: 1, onUpdate: (p) => (last = p) });
  await frames(200);
  other.cancel();
  expect(last).toBe(0);
  el.remove();
});

test("react: other elements work too, with their own props and refs", async () => {
  const view = screen();
  let input: HTMLInputElement | null = null;
  const more = { enter: { opacity: 0 }, press: { scale: 0.9 }, timing: { duration: 0.05 } };
  view.draw(
    h("form", null, [
      h(m.input, { key: "i", ...more, defaultValue: "a", type: "text", ref: (el: HTMLInputElement | null) => void (input = el) }),
      h(m.button, { key: "b", ...more, type: "button", disabled: false }, "x"),
      h(m.svg, { key: "s", ...more, width: 20, height: 20 }, h(m.circle, { r: 5, cx: 10, cy: 10, enter: { opacity: 0 }, timing: { duration: 0.05 } })),
    ]),
  );
  expect([input!.value, input!.type]).toEqual(["a", "text"]);
  const all5 = ["input", "button", "svg", "circle"].map((tag) => view.host.querySelector(tag)!);
  expect(all5.map((el) => el.getAnimations().length)).toEqual([1, 1, 1, 1]);
  await frames(200);
  pointer(all5[1]!, "pointerdown");
  await frames(200);
  expect(getComputedStyle(all5[1]!).scale).toBe("0.9");
  pointer(window, "pointerup");
  view.close();
});

const soft8 = { duration: 0.4 };
const filterOf = (el: Element) => getComputedStyle(el).filter;
const blurOf = (el: Element) => Number(/blur\(([\d.]+)px\)/.exec(filterOf(el))?.[1] ?? 0);

test("blur keeps the element's own filter and cleans up at zero", async () => {
  const el = box();
  el.style.filter = "grayscale(1) drop-shadow(rgb(0, 0, 0) 1px 1px 1px)";
  const own = filterOf(el);
  const controls = animate(el, { blur: [8, 0] }, soft8);
  controls.pause();
  controls.time = 0.1;
  expect(filterOf(el).startsWith(`${own} blur(`)).toBe(true);
  expect(blurOf(el)).toBeGreaterThan(0);
  expect(blurOf(el)).toBeLessThan(8);
  controls.play();
  await controls.finished;
  expect(filterOf(el)).toBe(own);
  expect(el.style.filter).toBe(own);
  expect(el.getAnimations()).toHaveLength(0);
  el.remove();
});

test("blur holds where it lands, follows a class filter, and leaves again", async () => {
  const el = box();
  const sheet = document.body.appendChild(document.createElement("style"));
  sheet.textContent = ".sepia{filter:sepia(1)}";
  el.className = "sepia";
  await animate(el, { blur: 6 }, soft8).finished;
  expect(filterOf(el)).toBe("sepia(1) blur(6px)");
  expect(el.style.filter).toBe("");
  const back = animate(el, { blur: 0 }, soft8);
  back.pause();
  back.time = 0.001;
  expect(blurOf(el)).toBeGreaterThan(5);
  back.play();
  await back.finished;
  expect(filterOf(el)).toBe("sepia(1)");
  expect(el.getAnimations()).toHaveLength(0);
  el.remove();
  sheet.remove();
});

test("blur retargets from where it is, and cancel or stop keep it sensible", async () => {
  const el = box();
  const first = animate(el, { blur: 10 }, { duration: 1, ease: [0, 0, 1, 1] });
  first.pause();
  first.time = 0.5;
  const second = animate(el, { blur: 0 }, soft8);
  second.pause();
  expect(blurOf(el)).toBeCloseTo(5, 0);
  second.cancel();
  expect(blurOf(el)).toBeCloseTo(5, 0);
  await animate(el, { blur: 4 }, soft8).finished;
  const third = animate(el, { blur: 12 }, soft8);
  third.cancel();
  expect(blurOf(el)).toBe(4);
  el.remove();
});

test("exit and enter blur both ways, never below zero", async () => {
  const el = box();
  el.style.filter = "brightness(1.2)";
  const arriving = enter(el, { blur: 8, opacity: 0 }, spring({ duration: 0.3, bounce: 0.5 }));
  arriving.pause();
  for (let time = 0; time <= arriving.duration; time += 0.02) {
    arriving.time = time;
    expect(filterOf(el)).toMatch(/^brightness\(1\.2\) blur\([\d.]+px\)$|^brightness\(1\.2\)$/);
  }
  arriving.play();
  await arriving.finished;
  expect(filterOf(el)).toBe("brightness(1.2)");
  const gone = exit(el, { blur: 8, opacity: 0 }, { duration: 0.6, ease: [0, 0, 1, 1], remove: false });
  await frames(250);
  expect(blurOf(el)).toBeGreaterThan(0.5);
  expect(blurOf(el)).toBeLessThan(7.5);
  await gone;
  expect(blurOf(el)).toBe(8);
  await enter(el, {}, soft8).finished;
  expect(filterOf(el)).toBe("brightness(1.2)");
  el.remove();
});

test("filter blur on exit starts from no filter instead of jumping", async () => {
  const el = box();
  const controls = animate(el, { filter: "blur(8px)" }, soft8);
  controls.pause();
  controls.time = 0.05;
  expect(blurOf(el)).toBeLessThan(4);
  el.remove();
});

test("hover blur comes and goes", async () => {
  const el = box();
  const stop = hover(el, { blur: 3 }, { duration: 0.05 });
  pointer(el, "pointerenter");
  await frames(200);
  expect(filterOf(el)).toBe("blur(3px)");
  pointer(el, "pointerleave");
  await frames(200);
  expect([filterOf(el), el.getAnimations().length]).toEqual(["none", 0]);
  stop();
  el.remove();
});

test("motionBlur smears a move and ends sharp", async () => {
  const el = box();
  el.style.filter = "grayscale(1)";
  const controls = animate(el, { x: 300 }, { duration: 0.4, motionBlur: 8 });
  controls.pause();
  controls.time = 0;
  expect(blurOf(el)).toBe(0);
  controls.time = 0.12;
  expect(blurOf(el)).toBeGreaterThan(2);
  expect(blurOf(el)).toBeLessThanOrEqual(8);
  controls.play();
  await controls.finished;
  expect(filterOf(el)).toBe("grayscale(1)");
  expect(el.getAnimations()).toHaveLength(0);
  el.remove();
});

test("motionBlur works on layout moves", async () => {
  const stage = box();
  const dot = stage.appendChild(document.createElement("div"));
  dot.style.cssText = "position:absolute;left:0;width:20px;height:20px";
  const controls = layout(stage, () => (dot.style.left = "200px"), { duration: 0.4, motionBlur: 6 });
  controls.pause();
  controls.time = 0.12;
  expect(blurOf(dot)).toBeGreaterThan(1);
  controls.play();
  await controls.finished;
  expect([filterOf(dot), dot.getAnimations().length]).toEqual(["none", 0]);
  stage.remove();
});

test("reduced motion skips blur but keeps the fade", async () => {
  const spy = vi.spyOn(window, "matchMedia").mockReturnValue({ matches: true } as MediaQueryList);
  const el = box();
  const controls = animate(el, { blur: [8, 0], opacity: [0, 1] }, { duration: 0.4 });
  controls.pause();
  controls.time = 0.1;
  expect(blurOf(el)).toBe(0);
  controls.cancel();
  animate(el, { x: 100 }, { duration: 0.4, motionBlur: 8 }).time = 0.1;
  expect(blurOf(el)).toBe(0);
  spy.mockRestore();
  el.remove();
});

test("bad blur is refused", () => {
  const el = box();
  expect(() => animate(el, { blur: "soft" })).toThrow(TypeError);
  expect(() => animate(el, { blur: -1 })).toThrow(TypeError);
  expect(() => animate(el, { blur: 2, filter: "none" })).toThrow(TypeError);
  el.remove();
});

test("react: popLayout exit blurs over the element's own filter", async () => {
  const view = screen();
  const item = (key: string) =>
    h(m.div, {
      key,
      style: { filter: "grayscale(1)", width: 20, height: 20 },
      exit: { opacity: 0, blur: 8 },
      timing: { duration: 0.6, ease: [0, 0, 1, 1] },
    });
  view.draw(h(Presence, { mode: "popLayout" }, item("a")));
  const el = view.host.firstElementChild!;
  view.draw(h(Presence, { mode: "popLayout" }, null));
  await frames(250);
  expect(filterOf(el)).toMatch(/^grayscale\(1\) blur\(/);
  expect(blurOf(el)).toBeGreaterThan(0.5);
  await frames(600);
  expect(el.isConnected).toBe(false);
  view.close();
});

const slide = { duration: 0.6, ease: [0.4, 0, 0.6, 1] as const };
const mover = () => {
  const el = box();
  el.style.cssText = "width:60px;height:60px;background:red";
  return el;
};
const ghosts = () => [...document.querySelectorAll<HTMLElement>("[data-trail]")];
const deviation = () =>
  (document.querySelector("feGaussianBlur")?.getAttribute("stdDeviation") ?? "0 0").split(" ").map(Number);

test("stretch pulls along the motion and leaves nothing behind", async () => {
  const el = mover();
  const controls = animate(el, { x: 600 }, { ...slide, motionBlur: stretch(0.3) });
  await frames(300);
  const matrix = new DOMMatrix(getComputedStyle(el).transform);
  expect(matrix.a).toBeGreaterThan(1.03);
  expect(matrix.d).toBeLessThan(0.99);
  await controls.finished;
  await frames(300);
  expect([getComputedStyle(el).transform, el.getAnimations().length]).toEqual(["none", 0]);
  el.remove();
});

test("directional blur follows the axis over the element's own filter", async () => {
  const el = mover();
  el.style.filter = "grayscale(1)";
  const controls = animate(el, { x: 600 }, { ...slide, motionBlur: directionalBlur(12) });
  await frames(300);
  expect(filterOf(el)).toMatch(/^grayscale\(1\) url\(/);
  const [x, y] = deviation();
  expect(x).toBeGreaterThan(2);
  expect(y).toBeLessThan(0.5);
  await controls.finished;
  await frames(300);
  expect([filterOf(el), el.getAnimations().length]).toEqual(["grayscale(1)", 0]);
  expect(document.querySelector("feGaussianBlur")).toBeNull();
  el.remove();
});

test("trail draws echoes behind and removes them", async () => {
  const el = mover();
  el.id = "trailed";
  /* The echoes part by drawn frames, not by time, so the move goes on until the test ends it. */
  const controls = animate(el, { x: 600 }, { duration: 30, ease: [0, 0, 1, 1], motionBlur: trail(3) });
  const places = () => ghosts().map((each) => each.getBoundingClientRect().x);
  await vi.waitUntil(() => places()[0]! > places()[2]!, { interval: 16, timeout: 10_000 });
  expect(ghosts()).toHaveLength(3);
  expect(document.querySelectorAll("#trailed")).toHaveLength(1);
  expect(el.getBoundingClientRect().x).toBeGreaterThan(places()[0]!);
  controls.time = controls.duration;
  expect(await controls.finished).toBe("finished");
  await expect.poll(() => ghosts().length, { timeout: 5000 }).toBe(0);
  el.remove();
});

test("effects combine, clean up on cancel, and work on layout moves", async () => {
  const stage = box();
  const dot = stage.appendChild(mover());
  dot.style.position = "absolute";
  dot.style.left = "0px";
  const controls = layout(stage, () => (dot.style.left = "600px"), {
    ...slide,
    motionBlur: [4, stretch(), directionalBlur(), trail(2)],
  });
  await frames(300);
  expect(ghosts()).toHaveLength(2);
  expect(deviation()[0]).toBeGreaterThan(1);
  controls.cancel();
  await frames(100);
  expect([ghosts().length, document.querySelector("feGaussianBlur"), dot.getAnimations().length]).toEqual([0, null, 0]);
  stage.remove();
});

test("effects are skipped under reduced motion", async () => {
  const spy = vi.spyOn(window, "matchMedia").mockReturnValue({ matches: true } as MediaQueryList);
  const el = mover();
  animate(el, { x: 600 }, { ...slide, motionBlur: [stretch(), directionalBlur(), trail()] });
  await frames(100);
  expect([ghosts().length, document.querySelector("feGaussianBlur"), el.getAnimations().length > 1]).toEqual([0, null, false]);
  spy.mockRestore();
  el.remove();
});

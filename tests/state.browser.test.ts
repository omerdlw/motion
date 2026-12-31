import { createElement as h, type ReactNode, StrictMode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test } from "vitest";
import { m, Presence } from "../src/react";

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const quick = { duration: 0.12 };
let close = () => {};
afterEach(() => {
  close();
  document.body.replaceChildren();
});

function screen() {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  close = () => root.unmount();
  return {
    host,
    draw: (node: ReactNode) => flushSync(() => root.render(node)),
    el: () => host.firstElementChild as HTMLElement,
  };
}
const opacity = (el: Element) => Number(getComputedStyle(el).opacity);
const x = (el: Element) => parseFloat(getComputedStyle(el).translate) || 0;

const box = (props: Record<string, unknown>) =>
  h(m.div, { timing: quick, ...props } as object);

test("animates from enter to animate on mount", async () => {
  const view = screen();
  let rested = 0;
  view.draw(box({ enter: { opacity: 0 }, animate: { opacity: 0.5 }, onRest: () => rested++ }));
  expect(opacity(view.el())).toBeLessThan(0.1);
  await expect.poll(() => rested).toBe(1);
  expect(opacity(view.el())).toBeCloseTo(0.5, 2);
});

test("StrictMode mount enters once", async () => {
  const view = screen();
  let rested = 0;
  view.draw(h(StrictMode, null, box({ enter: { x: 0 }, animate: { x: 40 }, onRest: () => rested++ })));
  await expect.poll(() => x(view.el())).toBe(40);
  await wait(60);
  expect(rested).toBe(1);
});

test("changing animate retargets and a removed key returns to CSS", async () => {
  const view = screen();
  view.draw(box({ enter: false, animate: { x: 10, opacity: 0.5 } }));
  expect([x(view.el()), opacity(view.el())]).toEqual([10, 0.5]);
  view.draw(box({ enter: false, animate: { x: 60 } }));
  await expect.poll(() => x(view.el())).toBe(60);
  await expect.poll(() => opacity(view.el())).toBe(1);
});

test("rapid toggles end at the last target and rest once", async () => {
  const view = screen();
  let rested = 0;
  const draw = (at: number) =>
    view.draw(box({ enter: false, animate: { x: at }, onRest: () => rested++ }));
  draw(0);
  await wait(20);
  rested = 0;
  for (const at of [100, 0, 100, 0, 70]) draw(at);
  await expect.poll(() => x(view.el())).toBe(70);
  await wait(60);
  expect(rested).toBe(1);
});

test("hover over an animate state returns to it", async () => {
  const view = screen();
  view.draw(box({ enter: false, animate: { x: 10 }, hover: { x: 30, timing: quick } }));
  view.el().dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" }));
  await expect.poll(() => x(view.el())).toBe(30);
  view.el().dispatchEvent(new PointerEvent("pointerleave", { pointerType: "mouse" }));
  await expect.poll(() => x(view.el())).toBe(10);
});

test("exit function receives the data of the render that removed it", async () => {
  const view = screen();
  const seen: unknown[] = [];
  let left = 0;
  const item = h(m.div, {
    key: "a",
    timing: quick,
    exit: (data: unknown) => (seen.push(data), { x: data as number }),
    onRest: (phase: string) => {
      if (phase === "exit") left++;
      expect(document.querySelector("#a")).not.toBeNull();
    },
    id: "a",
  } as object);
  view.draw(h(Presence, { data: 1 }, item));
  view.draw(h(Presence, { data: -50 }));
  await expect.poll(() => x(view.el())).toBeLessThan(-5);
  await expect.poll(() => view.host.children.length).toBe(0);
  expect([seen.at(-1), left]).toEqual([-50, 1]);
});

test("an exit that is called off enters back into its animate state", async () => {
  const view = screen();
  const item = box({ key: "a", enter: { opacity: 0 }, animate: { opacity: 0.8 }, exit: { opacity: 0 } });
  view.draw(h(Presence, null, item));
  await expect.poll(() => opacity(view.el())).toBeCloseTo(0.8, 2);
  view.draw(h(Presence, null));
  await wait(40);
  view.draw(h(Presence, null, item));
  await expect.poll(() => opacity(view.el())).toBeCloseTo(0.8, 2);
  expect(view.host.children).toHaveLength(1);
});

test("position mode moves without scaling", async () => {
  const view = screen();
  const draw = (moved: boolean) =>
    view.draw(
      h(m.div, {
        layout: true,
        layoutMode: "position",
        timing: { duration: 1, ease: [0, 0, 1, 1] },
        style: { position: "absolute", left: moved ? 200 : 0, top: 0, width: moved ? 200 : 100, height: 50 },
      } as object),
    );
  draw(false);
  draw(true);
  await wait(100);
  const rect = view.el().getBoundingClientRect();
  expect(rect.width).toBeCloseTo(200, 0);
  expect(rect.x).toBeLessThan(150);
  view.el().getAnimations().forEach((each) => each.cancel());
});

test("layout inside a scrolled container starts where the row was", async () => {
  const view = screen();
  const draw = (order: string[]) =>
    view.draw(
      h(
        "div",
        { style: { height: 100, overflow: "auto" } },
        order.map((id) =>
          h(m.div, { key: id, id, layout: true, timing: { duration: 1 }, style: { height: 40 } } as object),
        ),
      ),
    );
  const ids = ["a", "b", "c", "d", "e"];
  draw(ids);
  view.el().scrollTop = 80;
  const before = view.host.querySelector("#c")!.getBoundingClientRect().y;
  draw(["a", "b", "d", "c", "e"]);
  await Promise.resolve();
  const row = view.host.querySelector<HTMLElement>("#c")!;
  row.getAnimations().forEach((each) => {
    each.pause();
    each.currentTime = 0;
  });
  expect(Math.abs(row.getBoundingClientRect().y - before)).toBeLessThanOrEqual(1);
});

test("animateKey rests again for the same look; a still mount does not rest", async () => {
  const view = screen();
  const seen: string[] = [];
  const draw = (name: string) =>
    view.draw(box({ enter: false, animate: { x: 10 }, animateKey: name, onRest: () => seen.push(name) }));
  draw("held");
  await wait(60);
  expect(seen).toEqual([]);
  draw("hidden");
  await expect.poll(() => seen).toEqual(["hidden"]);
});

test("propagate={false} keeps inner children out of an outer exit", async () => {
  const view = screen();
  const seen: string[] = [];
  const draw = (shown: boolean) =>
    view.draw(
      h(
        Presence,
        null,
        shown &&
          h(
            m.div,
            { key: "outer", exit: { opacity: 0 }, timing: quick, onRest: () => seen.push("outer") },
            h(
              Presence,
              { propagate: false },
              h(m.span, {
                key: "inner",
                exit: { opacity: 0 },
                timing: { duration: 2 },
                onRest: () => seen.push("inner"),
              } as object, "a"),
            ),
          ),
      ),
    );
  draw(true);
  draw(false);
  await wait(60);
  expect(opacity(view.host.querySelector("span")!)).toBe(1);
  await expect.poll(() => view.host.childElementCount).toBe(0);
  expect(seen).toEqual(["outer"]);
});

test("exit wins over the held look and takes its own time", async () => {
  const view = screen();
  const draw = (shown: boolean) =>
    view.draw(
      h(
        Presence,
        null,
        shown &&
          h(m.div, {
            key: "a",
            enter: { opacity: 0 },
            animate: { opacity: 1, timing: quick },
            exit: { opacity: 0, timing: { duration: 0.4 } },
          } as object),
      ),
    );
  draw(true);
  await wait(200);
  draw(false);
  await wait(150);
  expect(view.host.childElementCount).toBe(1);
  expect(opacity(view.el())).toBeLessThan(0.95);
  await expect.poll(() => view.host.childElementCount).toBe(0);
});

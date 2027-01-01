import { createElement as h, type ReactNode, type Ref, StrictMode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, expect, test } from "vitest";
import { m, Presence, useScroll } from "../src/react";
import type { MotionValue } from "../src/store";

const quick = { duration: 0.1 };
let close = () => {};
afterEach(() => {
  close();
  close = () => {};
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
const frames = async (ms: number) => {
  const until = performance.now() + ms;
  while (performance.now() < until) await new Promise((done) => requestAnimationFrame(done));
};
const opacity = (el: Element) => Number(getComputedStyle(el).opacity);

test("m.create animates a component, keeps motion props from it and enters and exits", async () => {
  const view = screen();
  let given: string[] = [];
  const Link = ({ label, ...props }: { label: string; href: string; ref?: Ref<HTMLAnchorElement> }) => {
    given = Object.keys(props).sort();
    return h("a", props, label);
  };
  const Animated = m.create(Link);
  const item = h(Animated, {
    key: "a",
    href: "#a",
    label: "a",
    enter: { opacity: 0 },
    exit: { opacity: 0 },
    timing: quick,
  });
  view.draw(h(StrictMode, null, h(Presence, null, item)));
  expect(given).toEqual(["href", "ref"]);
  expect(opacity(view.el())).toBeLessThan(0.5);
  await expect.poll(() => opacity(view.el())).toBe(1);
  view.draw(h(StrictMode, null, h(Presence, null)));
  await expect.poll(() => view.host.childElementCount).toBe(0);
});

test("m.create gives one component for one input, passes the ref on and releases it", () => {
  const view = screen();
  const Box = (props: { ref?: Ref<HTMLDivElement> }) => h("div", props);
  expect(m.create(Box)).toBe(m.create(Box));
  expect(m.create(Box).displayName).toBe("m.create(Box)");
  const ref = { current: null as HTMLDivElement | null };
  view.draw(h(m.create(Box), { ref }));
  const node = view.el();
  expect(ref.current).toBe(node);
  view.draw(h(m.create(Box), { ref }));
  expect(view.el()).toBe(node);
  view.draw(null);
  expect(ref.current).toBeNull();
});

const scroller = (inner: ReactNode, ref?: Ref<HTMLDivElement>) =>
  h("div", { ref, style: { height: 100, overflow: "auto" } }, h("div", { style: { height: 500 } }, inner));

test("useScroll follows a container given as a ref, in StrictMode, and stops on unmount", async () => {
  const view = screen();
  const ref = { current: null as HTMLDivElement | null };
  let progress!: MotionValue<number>;
  const Bar = () => {
    progress = useScroll({ container: ref });
    return null;
  };
  // The hook is inside the container, so its effects run before the ref is set.
  view.draw(h(StrictMode, null, scroller(h(Bar), ref)));
  const node = view.el();
  node.scrollTop = 200;
  await expect.poll(() => progress.get()).toBeCloseTo(0.5, 2);
  view.draw(null);
  document.body.append(node);
  node.scrollTop = 400;
  await frames(100);
  expect(progress.get()).toBeCloseTo(0.5, 2);
});

test("useScroll waits for a target that mounts later", async () => {
  const view = screen();
  const container = { current: null as HTMLDivElement | null };
  const target = { current: null as HTMLDivElement | null };
  let progress!: MotionValue<number>;
  const Page = ({ late }: { late: boolean }) => {
    progress = useScroll({ container, target, offset: ["start start", "end start"] });
    return scroller(late && h("div", { ref: target, style: { height: 100 } }), container);
  };
  view.draw(h(Page, { late: false }));
  view.el().scrollTop = 50;
  await frames(100);
  expect(progress.get()).toBe(0);
  view.draw(h(Page, { late: true }));
  await expect.poll(() => progress.get()).toBeCloseTo(0.5, 2);
});

test("useScroll renders on the server", () => {
  const Bar = () => h("i", null, String(useScroll().get()));
  expect(renderToString(h(Bar))).toBe("<i>0</i>");
});

const quickly = { duration: 0.05 };
const revealed = (props: Record<string, unknown>) =>
  h(m.div, {
    animate: { opacity: 0.2 },
    inView: { opacity: 1 },
    timing: quickly,
    style: { height: 40, marginTop: 200 },
    ...props,
  } as object);

function reveal(props: Record<string, unknown> = {}, strict = false) {
  const view = screen();
  const root = { current: null as HTMLDivElement | null };
  const draw = (extra: Record<string, unknown> = {}) => {
    const tree = scroller(revealed({ inViewOptions: { root, ...(props.options as object) }, ...extra }), root);
    view.draw(strict ? h(StrictMode, null, tree) : tree);
  };
  draw();
  const target = () => view.el().firstElementChild!.firstElementChild as HTMLElement;
  return { ...view, draw, target, to: (top: number) => (view.el().scrollTop = top) };
}

test("inView holds its look while in view and gives it back", async () => {
  const view = reveal({}, true);
  await frames(100);
  expect(opacity(view.target())).toBeCloseTo(0.2, 2);
  view.to(180);
  await expect.poll(() => opacity(view.target())).toBe(1);
  view.to(0);
  await expect.poll(() => opacity(view.target())).toBeCloseTo(0.2, 2);
});

test("inView with once keeps its look after leaving and renders", async () => {
  const view = reveal({ options: { once: true } }, true);
  await expect.poll(() => opacity(view.target())).toBeCloseTo(0.2, 2);
  view.to(180);
  await expect.poll(() => opacity(view.target())).toBe(1);
  view.draw();
  view.to(0);
  await frames(150);
  expect(opacity(view.target())).toBe(1);
  view.draw({ inView: undefined });
  await expect.poll(() => opacity(view.target())).toBeCloseTo(0.2, 2);
});

test("hover stays over inView, and a changed inView applies while in view", async () => {
  const view = reveal();
  view.draw({ hover: { opacity: 0.6 } });
  await expect.poll(() => opacity(view.target())).toBeCloseTo(0.2, 2);
  view.to(180);
  await expect.poll(() => opacity(view.target())).toBe(1);
  view.target().dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" }));
  await expect.poll(() => opacity(view.target())).toBeCloseTo(0.6, 2);
  view.target().dispatchEvent(new PointerEvent("pointerleave", { pointerType: "mouse" }));
  view.draw({ inView: { opacity: 0.8 } });
  await expect.poll(() => opacity(view.target())).toBeCloseTo(0.8, 2);
});

test("exit wins over inView and the element still leaves", async () => {
  const view = screen();
  const item = h(m.div, { key: "a", inView: { opacity: 0.8 }, exit: { opacity: 0 }, timing: quickly } as object, "a");
  view.draw(h(Presence, null, item));
  await expect.poll(() => opacity(view.el())).toBeCloseTo(0.8, 2);
  view.draw(h(Presence, null));
  await expect.poll(() => view.host.childElementCount).toBe(0);
});

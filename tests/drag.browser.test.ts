import { afterEach, expect, test, vi } from "vitest";
import { drag, type DragOptions } from "../src/drag";
import { value } from "../src/store";

afterEach(() => document.body.replaceChildren());

const box = () => document.body.appendChild(document.createElement("div"));
const point = (target: EventTarget, type: string, x: number, y: number, pointerId = 1) =>
  target.dispatchEvent(
    new PointerEvent(type, { clientX: x, clientY: y, pointerId, isPrimary: true, button: 0, bubbles: true }),
  );

function start(options: Partial<DragOptions> = {}) {
  const el = box();
  const x = value(0);
  const y = value(0);
  const spies = { onStart: vi.fn(), onMove: vi.fn(), onEnd: vi.fn() };
  const handle = drag(el, { y, ...spies, ...options });
  return { el, x, y, handle, ...spies };
}

test("a move under the threshold is not a drag", () => {
  const { el, onStart, onEnd } = start();
  point(el, "pointerdown", 0, 0);
  point(window, "pointermove", 0, 2);
  point(window, "pointerup", 0, 2);
  expect([onStart.mock.calls.length, onEnd.mock.calls.length]).toEqual([0, 0]);
});

test("only the given axis follows", () => {
  const { el, x, y } = start();
  point(el, "pointerdown", 0, 0);
  point(window, "pointermove", 40, 30);
  expect([x.get(), y.get()]).toEqual([0, 30]);
  point(window, "pointerup", 40, 30);
});

const tick = () => new Promise((done) => setTimeout(done, 20));

test("elastic past a constraint, then back to it", async () => {
  const { el, y, onEnd } = start({ constraints: { top: 0, bottom: 0 }, elastic: { top: 0, bottom: 0.5 } });
  point(el, "pointerdown", 0, 0);
  await tick();
  point(window, "pointermove", 0, -40);
  expect(y.get()).toBe(0);
  await tick();
  point(window, "pointermove", 0, 100);
  expect(y.get()).toBe(50);
  point(window, "pointerup", 0, 100);
  const [info] = onEnd.mock.calls[0]!;
  expect(info.offset).toEqual({ x: 0, y: 100 });
  expect(info.velocity.y).toBeGreaterThan(0);
  await expect.poll(() => y.get(), { timeout: 3000 }).toBe(0);
});

test("listen false waits for start()", () => {
  const { el, y, handle } = start({ listen: false });
  el.addEventListener("pointerdown", () => {});
  point(el, "pointerdown", 0, 0);
  point(window, "pointermove", 0, 30);
  expect(y.get()).toBe(0);
  handle.start(new PointerEvent("pointerdown", { clientX: 0, clientY: 0, pointerId: 1, isPrimary: true, button: 0 }));
  point(window, "pointermove", 0, 30);
  expect(y.get()).toBe(30);
  point(window, "pointerup", 0, 30);
});

test("a second pointer is ignored", () => {
  const { el, y } = start();
  point(el, "pointerdown", 0, 0);
  point(el, "pointerdown", 0, 0, 2);
  point(window, "pointermove", 0, 90, 2);
  expect(y.get()).toBe(0);
  point(window, "pointerup", 0, 0);
});

test("Escape and pointercancel go back to where it was", async () => {
  for (const cancel of [
    () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true })),
    () => point(window, "pointercancel", 0, 50),
  ]) {
    const { el, y, onEnd } = start();
    point(el, "pointerdown", 0, 0);
    point(window, "pointermove", 0, 50);
    cancel();
    await expect.poll(() => y.get()).toBe(0);
    point(window, "pointermove", 0, 80);
    expect(y.get()).toBe(0);
    expect(onEnd).not.toHaveBeenCalled();
  }
});

test("stop() and a removed element leave nothing listening", () => {
  const stopped = start();
  point(stopped.el, "pointerdown", 0, 0);
  stopped.handle.stop();
  point(window, "pointermove", 0, 30);
  point(stopped.el, "pointerdown", 0, 0);
  point(window, "pointermove", 0, 30);
  expect(stopped.y.get()).toBe(0);

  const removed = start();
  point(removed.el, "pointerdown", 0, 0);
  point(window, "pointermove", 0, 10);
  removed.el.remove();
  point(window, "pointermove", 0, 40);
  expect(removed.onMove).toHaveBeenCalledTimes(1);
});

test("a cancelled drag says so once, and a press that never moved does not", () => {
  const onCancel = vi.fn();
  const el = document.body.appendChild(document.createElement("div"));
  const handle = drag(el, { y: value(0), onCancel });
  point(el, "pointerdown", 0, 0);
  point(window, "pointercancel", 0, 0);
  expect(onCancel).not.toHaveBeenCalled();

  point(el, "pointerdown", 0, 0);
  point(window, "pointermove", 0, 50);
  point(window, "pointercancel", 0, 50);
  expect(onCancel).toHaveBeenCalledTimes(1);
  handle.stop();
  el.remove();
});

test("another element losing focus to the press does not cancel the drag", () => {
  const onCancel = vi.fn();
  const { el, y, onEnd } = start({ onCancel });
  const button = document.body.appendChild(document.createElement("button"));
  button.focus();
  point(el, "pointerdown", 0, 0);
  /* A synthetic press moves no focus, so the blur that follows a real one is sent by hand. */
  button.dispatchEvent(new FocusEvent("blur"));
  point(window, "pointermove", 0, 50);
  expect(y.get()).toBe(50);
  button.dispatchEvent(new FocusEvent("blur"));
  point(window, "pointermove", 0, 60);
  expect(y.get()).toBe(60);
  point(window, "pointerup", 0, 60);
  expect(onEnd).toHaveBeenCalledTimes(1);
  expect(onCancel).not.toHaveBeenCalled();
});

test("the window losing focus cancels the drag", async () => {
  const onCancel = vi.fn();
  const { el, y, onEnd } = start({ onCancel });
  point(el, "pointerdown", 0, 0);
  point(window, "pointermove", 0, 50);
  window.dispatchEvent(new FocusEvent("blur"));
  expect(onCancel).toHaveBeenCalledTimes(1);
  await expect.poll(() => y.get()).toBe(0);
  point(window, "pointermove", 0, 80);
  expect(y.get()).toBe(0);
  expect(onEnd).not.toHaveBeenCalled();
});

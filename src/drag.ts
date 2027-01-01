import type { MotionValue } from "./store.ts";

export interface DragInfo {
  offset: { x: number; y: number };
  velocity: { x: number; y: number };
}

export interface Edges {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
}

export interface DragOptions {
  x?: MotionValue<number>;
  y?: MotionValue<number>;
  constraints?: Edges;
  /** How much of the way past a constraint it still follows. */
  elastic?: number | Edges;
  threshold?: number;
  listen?: boolean;
  onStart?(): void;
  onMove?(info: DragInfo): void;
  onEnd?(info: DragInfo): void;
  /** A drag that was broken off; `onEnd` does not follow. */
  onCancel?(): void;
}

export interface Drag {
  start(event: PointerEvent): void;
  stop(): void;
}

const WINDOW = 80;
const BACK = { duration: 0.4, bounce: 0 };

export function drag(element: HTMLElement, options: DragOptions): Drag {
  const { x, y, constraints = {}, elastic = 0.35, threshold = 3, listen = true } = options;
  let end: (() => void) | null = null;

  const give = (edge: keyof Edges) => (typeof elastic === "number" ? elastic : (elastic[edge] ?? 0));
  const axes = [
    { name: "x", value: x, low: constraints.left, high: constraints.right, under: give("left"), over: give("right") },
    { name: "y", value: y, low: constraints.top, high: constraints.bottom, under: give("top"), over: give("bottom") },
  ] as const;

  function start(down: PointerEvent) {
    if (end || down.button !== 0 || !down.isPrimary) return;
    const from = [0, 0];
    let samples: { at: number; x: number; y: number }[] = [];
    let dragging = false;
    let selection = "";
    const listeners = new AbortController();
    const wire = { capture: true, signal: listeners.signal };

    const offsetOf = (event: PointerEvent) => ({
      x: event.clientX - down.clientX,
      y: event.clientY - down.clientY,
    });

    function infoOf(event: PointerEvent): DragInfo {
      const offset = offsetOf(event);
      samples.push({ at: event.timeStamp, ...offset });
      samples = samples.filter((sample) => event.timeStamp - sample.at <= WINDOW);
      const first = samples[0]!;
      const seconds = (event.timeStamp - first.at) / 1000;
      return {
        offset,
        velocity:
          seconds > 0
            ? { x: (offset.x - first.x) / seconds, y: (offset.y - first.y) / seconds }
            : { x: 0, y: 0 },
      };
    }

    function finish() {
      listeners.abort();
      if (dragging) element.style.userSelect = selection;
      end = null;
    }

    function cancel() {
      const moved = dragging;
      finish();
      if (!moved) return;
      axes.forEach((axis, i) => axis.value?.animate(from[i]!, BACK));
      options.onCancel?.();
    }

    end = finish;
    window.addEventListener(
      "pointermove",
      (event) => {
        if (event.pointerId !== down.pointerId) return;
        if (!element.isConnected) return finish();
        const offset = offsetOf(event);
        if (!dragging) {
          const reach = Math.hypot(x ? offset.x : 0, y ? offset.y : 0);
          if (reach < threshold) return;
          dragging = true;
          selection = element.style.userSelect;
          element.style.userSelect = "none";
          samples = [{ at: down.timeStamp, x: 0, y: 0 }];
          axes.forEach((axis, i) => {
            axis.value?.stop();
            from[i] = axis.value?.get() ?? 0;
          });
          options.onStart?.();
        }
        axes.forEach(({ name, value, low, high, under, over }, i) => {
          if (!value) return;
          let next = from[i]! + offset[name];
          if (low !== undefined && next < low) next = low + (next - low) * under;
          if (high !== undefined && next > high) next = high + (next - high) * over;
          value.set(next);
        });
        options.onMove?.(infoOf(event));
      },
      wire,
    );
    window.addEventListener(
      "pointerup",
      (event) => {
        if (event.pointerId !== down.pointerId) return;
        const moved = dragging;
        const info = moved ? infoOf(event) : null;
        finish();
        if (!info) return;
        for (const { name, value, low, high } of axes) {
          if (!value) continue;
          const here = value.get();
          const inside = Math.min(high ?? here, Math.max(low ?? here, here));
          if (inside !== here) value.animate(inside, { ...BACK, velocity: info.velocity[name] });
        }
        options.onEnd?.(info);
      },
      wire,
    );
    window.addEventListener(
      "pointercancel",
      (event) => {
        if (event.pointerId === down.pointerId) cancel();
      },
      wire,
    );
    window.addEventListener(
      "blur",
      (event) => {
        /* Capturing also hears every element that loses focus, which a press itself can cause. */
        if (event.target === window) cancel();
      },
      wire,
    );
    window.addEventListener(
      "keydown",
      (event) => {
        if (event.key !== "Escape" || !dragging) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        cancel();
      },
      wire,
    );
  }

  if (listen) element.addEventListener("pointerdown", start);
  return {
    start,
    stop() {
      end?.();
      element.removeEventListener("pointerdown", start);
    },
  };
}

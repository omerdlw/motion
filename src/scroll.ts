import { elements, type Target } from "./animate.ts";
import { type Controls, deferred } from "./controls.ts";
import { generator, type TimingOptions } from "./generators.ts";
import { prefersReduced } from "./reduced.ts";

export type Edge = `${string} ${string}`;

export interface ScrollOptions {
  target?: Element;
  container?: Element;
  axis?: "x" | "y";
  offset?: [Edge, Edge];
}

const NAMED: Record<string, number> = { start: 0, center: 0.5, end: 1 };

function fraction(word: string) {
  const value = NAMED[word] ?? Number(word);
  if (!Number.isFinite(value)) throw new TypeError(`motion: unknown scroll edge "${word}"`);
  return value;
}

const clamp = (value: number, most = 1) => Math.min(most, Math.max(0, value));
const scrollerOf = (container?: Element) => container ?? document.documentElement;

export function scroll(
  linked: ((progress: number) => void) | Controls,
  { target, container: given, axis = "y", offset = ["start end", "end start"] }: ScrollOptions = {},
): () => void {
  const container = given === document.documentElement ? undefined : given;
  const scroller = scrollerOf(container);
  const x = axis === "x";
  const [at, size, inner] = x
    ? (["scrollLeft", "scrollWidth", "clientWidth"] as const)
    : (["scrollTop", "scrollHeight", "clientHeight"] as const);
  const edges = offset.map((edge) => edge.trim().split(/\s+/).map(fraction));
  const report =
    typeof linked === "function"
      ? linked
      : (progress: number) => void (linked.time = progress * linked.duration);
  if (typeof linked !== "function") linked.pause();

  function place(element: Element) {
    let sum = 0;
    for (let node = element as HTMLElement | null; node; node = node.offsetParent as HTMLElement | null) {
      const parent = node.offsetParent as HTMLElement | null;
      sum += x ? node.offsetLeft + (parent?.clientLeft ?? 0) : node.offsetTop + (parent?.clientTop ?? 0);
    }
    return sum;
  }

  function measure(element: Element): [start: number, length: number] {
    if (element instanceof HTMLElement) {
      const start = container
        ? place(element) - place(container) - (x ? container.clientLeft : container.clientTop)
        : place(element);
      return [start, x ? element.offsetWidth : element.offsetHeight];
    }
    const rect = element.getBoundingClientRect();
    const origin = container?.getBoundingClientRect();
    return x
      ? [rect.left - (origin?.left ?? 0) + scroller.scrollLeft, rect.width]
      : [rect.top - (origin?.top ?? 0) + scroller.scrollTop, rect.height];
  }

  function progress() {
    const view = scroller[inner];
    const position = Math.abs(scroller[at]);
    if (!target) {
      const most = scroller[size] - view;
      return most > 0 ? clamp(position / most) : 0;
    }
    let [start, length] = measure(target);
    if (x && getComputedStyle(scroller).direction === "rtl") start = view - start - length;
    const [from = 0, to = 0] = edges.map(([own = 0, seen = 0]) => start + own * length - seen * view);
    return to === from ? Number(position >= from) : clamp((position - from) / (to - from));
  }

  let frame = 0;
  const update = () => {
    frame = 0;
    report(progress());
  };
  const queue = () => {
    frame ||= requestAnimationFrame(update);
  };
  const source: EventTarget = container ?? window;
  source.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", queue);
  const resized = new ResizeObserver(queue);
  const watch = () => {
    for (const element of [scroller, ...scroller.children, ...(target ? [target] : [])])
      resized.observe(element);
  };
  watch();
  const grown = new MutationObserver(() => {
    watch();
    queue();
  });
  grown.observe(scroller, { childList: true, subtree: true });
  update();

  return () => {
    cancelAnimationFrame(frame);
    source.removeEventListener("scroll", queue);
    window.removeEventListener("resize", queue);
    resized.disconnect();
    grown.disconnect();
  };
}

export interface InViewOptions {
  root?: Element;
  margin?: string;
  amount?: "some" | "all" | number;
  once?: boolean;
}

/** Fine enough to hear when an element taller or wider than the view fills it. */
const STEPS = Array.from({ length: 1001 }, (_, i) => i / 1000);

/** An element too large to show the asked amount counts once it fills the view. */
function filled({ boundingClientRect: own, intersectionRect: seen, rootBounds: view }: IntersectionObserverEntry) {
  if (!view || (own.width <= view.width && own.height <= view.height)) return false;
  const fills = (got: number, size: number, most: number) => got >= Math.min(size, most) - size / 1000 - 1;
  return fills(seen.width, own.width, view.width) && fills(seen.height, own.height, view.height);
}

export function inView(
  target: Target,
  entered: (element: Element) => void | (() => void),
  { root, margin, amount = "some", once = false }: InViewOptions = {},
): () => void {
  const threshold = amount === "all" ? 1 : amount === "some" ? 0 : amount;
  const leaving = new Map<Element, void | (() => void)>();
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const { target: element, isIntersecting, intersectionRatio } = entry;
        const inside =
          isIntersecting && (intersectionRatio >= threshold - 0.001 || (threshold > 0 && filled(entry)));
        if (inside === leaving.has(element)) continue;
        if (inside) {
          leaving.set(element, entered(element));
          if (once) observer.unobserve(element);
        } else {
          leaving.get(element)?.();
          leaving.delete(element);
        }
      }
    },
    { root, rootMargin: margin, threshold: threshold > 0 ? [threshold, ...STEPS] : threshold },
  );
  for (const element of elements(target)) observer.observe(element);
  return () => {
    observer.disconnect();
    // With `once` nothing watches them leave, so this is where they are cleaned up.
    if (once) {
      for (const leave of leaving.values()) leave?.();
      leaving.clear();
    }
  };
}

export interface Trip {
  readonly finished: Promise<"finished" | "cancelled">;
  stop(): void;
}

export type ScrollToOptions = TimingOptions & { container?: Element; reduced?: "respect" | "ignore" };

const BY_HAND = ["wheel", "touchstart", "pointerdown", "keydown"];
const trips = new WeakMap<Element, Trip>();

export function scrollTo(top: number, options: ScrollToOptions = {}): Trip {
  if (!Number.isFinite(top)) throw new TypeError("motion: scroll position must be a finite number");
  const scroller = scrollerOf(options.container);
  trips.get(scroller)?.stop();
  const goal = clamp(top, scroller.scrollHeight - scroller.clientHeight);
  const from = scroller.scrollTop;
  const timed = ["duration", "ease", "bounce", "stiffness"].some((key) => key in options);
  const track = generator(
    timed ? options : { duration: Math.min(1.8, 0.7 + Math.abs(goal - from) / 3000) },
    from,
    goal,
  );
  const jump = (value: number) => scroller.scrollTo({ top: value, behavior: "instant" });
  const { promise, resolve } = deferred();
  let frame = 0;
  let began = 0;

  const end = (outcome: "finished" | "cancelled") => {
    cancelAnimationFrame(frame);
    for (const type of BY_HAND) window.removeEventListener(type, stop, true);
    resolve(outcome);
  };
  const stop = () => end("cancelled");
  const step = (now: number) => {
    began ||= now;
    const { value, done } = track.at((now - began) / 1000);
    jump(done ? goal : value);
    if (done) end("finished");
    else frame = requestAnimationFrame(step);
  };
  const trip: Trip = { finished: promise as Trip["finished"], stop };
  trips.set(scroller, trip);

  if (from === goal || (options.reduced !== "ignore" && prefersReduced())) {
    jump(goal);
    end("finished");
  } else {
    for (const type of BY_HAND) window.addEventListener(type, stop, { capture: true, passive: true });
    frame = requestAnimationFrame(step);
  }
  return trip;
}

import { animate, type AnimateOptions } from "./animate.ts";
import type { Controls } from "./controls.ts";
import { enter, exit } from "./behaviors.ts";
import { copyOf } from "./copy.ts";
import { prefersReduced } from "./reduced.ts";
import { dispose, type State } from "./stage.ts";

export interface TransitionOptions {
  root?: () => Element | null;
  exit?: State;
  enter?: State;
  timing?: AnimateOptions;
  carryTiming?: AnimateOptions;
  carry?: string | string[];
}

export interface Transition {
  readonly finished: Promise<"finished" | "cancelled">;
  skip(): void;
  cancel(): void;
}

interface Flyer {
  name: string;
  node: HTMLElement;
  opacity: number;
}

interface Active {
  flyers: Flyer[];
  supersede(next: Element | null): void;
}

let active: Active | null = null;

const CARRY = "data-carry";
const FLYING = "data-flying";

const rootOf = () => document.querySelector("main") ?? document.body;
const carried = (root: Element) => [...root.querySelectorAll<HTMLElement>(`[${CARRY}]`)];

function park(node: HTMLElement, { x, y, width, height }: DOMRect, radius: string) {
  Object.assign(node.style, {
    position: "fixed",
    left: `${x}px`,
    top: `${y}px`,
    width: `${width}px`,
    height: `${height}px`,
    margin: "0",
    translate: "none",
    scale: "none",
    rotate: "none",
    transform: "none",
    boxSizing: "border-box",
    borderRadius: radius,
    visibility: "visible",
    pointerEvents: "none",
    zIndex: "2147483646",
  });
}

function lift(element: HTMLElement): Flyer | null {
  const rect = element.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return null;
  const node = copyOf(element);
  const name = element.getAttribute(CARRY)!;
  const style = getComputedStyle(element);
  const opacity = Number(style.opacity);
  for (const each of [node, ...node.querySelectorAll("[id]")]) each.removeAttribute("id");
  node.removeAttribute(CARRY);
  node.setAttribute(FLYING, name);
  node.setAttribute("aria-hidden", "true");
  park(node, rect, style.borderTopLeftRadius);
  node.style.transition = "none";
  document.documentElement.append(node);
  return { name, node, opacity };
}

function hold({ node }: Flyer) {
  const rect = node.getBoundingClientRect();
  const { borderTopLeftRadius: radius, opacity } = getComputedStyle(node);
  node.style.opacity = opacity;
  for (const animation of node.getAnimations()) animation.cancel();
  park(node, rect, radius);
}

export function transition(
  change: (signal: AbortSignal) => void | Promise<void>,
  {
    root = rootOf,
    exit: leaving = { opacity: 0 },
    enter: arriving = { opacity: 0 },
    timing = { duration: 0.5 },
    carryTiming = { duration: 0.8, bounce: 0.12 },
    carry,
  }: TransitionOptions = {},
): Transition {
  const wanted = (name: string) => carry === undefined || [carry].flat().includes(name);
  const still = prefersReduced();
  const old = still ? null : root();
  const previous = active;
  const inherited: Flyer[] = [];
  for (const flyer of previous?.flyers ?? []) {
    if (!flyer.node.isConnected) continue;
    if (!old || !wanted(flyer.name)) flyer.node.remove();
    else {
      hold(flyer);
      inherited.push(flyer);
    }
  }
  previous?.supersede(old);

  let over = false;
  let swapping: Promise<void> | null = null;
  let arrival: Controls | null = null;
  let unfollow = () => {};
  const abort = new AbortController();
  const hidden = new Map<HTMLElement, [visibility: string, transition: string]>();
  const hide = (element: HTMLElement) => {
    if (!hidden.has(element))
      hidden.set(element, [element.style.visibility, element.style.transition]);
    element.style.transition = "none";
    element.style.visibility = "hidden";
  };

  const flyers = [...inherited];
  if (old)
    for (const element of carried(old)) {
      const name = element.getAttribute(CARRY)!;
      if (!wanted(name)) continue;
      if (!flyers.some((each) => each.name === name)) {
        const flyer = lift(element);
        if (!flyer) continue;
        flyers.push(flyer);
      }
      hide(element);
    }

  let resolve!: (outcome: "finished" | "cancelled") => void;
  let reject!: (error: unknown) => void;
  const finished = new Promise<"finished" | "cancelled">((done, fail) => {
    resolve = done;
    reject = fail;
  });

  const swap = () => (swapping ??= Promise.resolve().then(() => change(abort.signal)));

  function release(keepFlyers: boolean) {
    over = true;
    if (active === mine) active = null;
    unfollow();
    for (const [element, [visibility, transition]] of hidden) {
      element.style.visibility = visibility;
      void element.offsetWidth;
      element.style.transition = transition;
    }
    hidden.clear();
    if (!keepFlyers) for (const { node } of flyers) node.remove();
  }

  const back = (element: Element) => void enter(element, {}, { duration: 0 });
  const restore = () => {
    if (!arrival) return old ? back(old) : undefined;
    arrival.time = arrival.duration;
    arrival.stop();
  };

  const mine: Active = {
    flyers,
    supersede(next) {
      release(true);
      abort.abort();
      if (old && old !== next) restore();
      resolve("cancelled");
    },
  };
  active = mine;

  async function run() {
    if (old) await exit(old, leaving, { ...timing, remove: false });
    if (over) return;
    await swap();
    if (over) return;
    const next = old && root();
    if (old && next === old) back(old);
    else if (old) dispose(old);
    const flights: Promise<unknown>[] = [];
    if (next) {
      const goals = new Map(carried(next).map((each) => [each.getAttribute(CARRY)!, each]));
      const flying: { node: HTMLElement; left: number; top: number }[] = [];
      for (const { name, node, opacity } of flyers) {
        const goal = goals.get(name);
        const rect = goal?.getBoundingClientRect();
        if (!goal || !rect || rect.width === 0) {
          flights.push(animate(node, { opacity: 0 }, timing).finished);
          continue;
        }
        const from = node.getBoundingClientRect();
        hide(goal);
        flying.push({ node, left: from.x, top: from.y });
        flights.push(
          animate(
            node,
            {
              opacity: [Number(getComputedStyle(node).opacity), opacity],
              x: [0, rect.x - from.x],
              y: [0, rect.y - from.y],
              width: [`${from.width}px`, `${rect.width}px`],
              height: [`${from.height}px`, `${rect.height}px`],
              borderRadius: [
                getComputedStyle(node).borderTopLeftRadius,
                getComputedStyle(goal).borderTopLeftRadius,
              ],
            },
            carryTiming,
          ).finished,
        );
      }
      const [atX, atY] = [scrollX, scrollY];
      const follow = () => {
        for (const { node, left, top } of flying) {
          node.style.left = `${left + atX - scrollX}px`;
          node.style.top = `${top + atY - scrollY}px`;
        }
      };
      window.addEventListener("scroll", follow, { passive: true });
      unfollow = () => window.removeEventListener("scroll", follow);
      arrival = enter(next, arriving, timing);
      flights.push(arrival.finished);
    }
    await Promise.all(flights);
    if (over) return;
    release(false);
    resolve("finished");
  }

  run().catch((error) => {
    if (over) return;
    release(false);
    restore();
    reject(error);
  });

  return {
    finished,
    skip() {
      if (over) return;
      release(false);
      restore();
      swap().then(() => resolve("finished"), reject);
    },
    cancel() {
      if (over) return;
      release(false);
      abort.abort();
      restore();
      resolve("cancelled");
    },
  };
}

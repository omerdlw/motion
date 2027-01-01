import { type AnimateOptions, delayOf, watch } from "./animate.ts";
import { assertSpeed, assertTime, type Controls, deferred, group, type Outcome } from "./controls.ts";
import { type Generator, generator, type TimingOptions } from "./generators.ts";
import { playChannel } from "./native.ts";
import { isInstant, prefersReduced } from "./reduced.ts";
import { parts, smearOf } from "./smear.ts";

type Box = [x: number, y: number, width: number, height: number];

interface Seen {
  box: Box;
  velocity: Box;
  ahead: ((after: number) => Box) | null;
  held: boolean;
  name: string | null;
  place: Place | null;
}

interface Flight {
  velocity(): Box;
  ahead(): (after: number) => Box;
  held(): boolean;
  release(): void;
  hold(): (() => void) | null;
}

interface Item {
  element: Element;
  from: Box;
  to: Box;
  tracks: Generator[];
  moving: boolean;
  fixed: boolean;
  delay: number;
  options: AnimateOptions;
  coast: ((time: number) => Box) | null;
  ahead: ((after: number) => Box) | null;
}

const flights = new WeakMap<Element, Flight>();

const CORNERS = [
  "borderTopLeftRadius",
  "borderTopRightRadius",
  "borderBottomRightRadius",
  "borderBottomLeftRadius",
] as const;

const still = (): Box => [0, 0, 0, 0];
const round = (value: number) => Math.round(value * 10000) / 10000;

function tracked(root: Element) {
  return [...new Set([root, ...root.children, ...root.querySelectorAll("[data-layout]")])];
}

const REPLACED = new Set(["IMG", "VIDEO", "CANVAS", "IFRAME", "INPUT", "TEXTAREA", "SELECT", "svg"]);

function isFixed(element: Element) {
  for (let node: Element | null = element; node; node = node.parentElement)
    if (getComputedStyle(node).position === "fixed") return true;
  return false;
}

function measure(element: Element): { box: Box; fixed: boolean } | null {
  if (getComputedStyle(element).display === "inline" && !REPLACED.has(element.tagName)) return null;
  const { x, y, width, height } = element.getBoundingClientRect();
  if (element.getClientRects().length === 0) return null;
  const fixed = isFixed(element);
  return { box: [fixed ? x : x + scrollX, fixed ? y : y + scrollY, width, height], fixed };
}

type Place = [parent: Element, x: number, y: number];

function placeOf(element: Element): Place | null {
  const parent = element.parentElement;
  if (!parent) return null;
  const own = element.getBoundingClientRect();
  const around = parent.getBoundingClientRect();
  return [parent, own.x - around.x, own.y - around.y];
}

function rides(element: Element, prior: Seen, box: Box, all: Set<Element>) {
  const place = placeOf(element);
  if (!prior.name || !place || prior.place?.[0] !== place[0]) return false;
  if (Math.abs(place[1] - prior.place[1]) > 0.5 || Math.abs(place[2] - prior.place[2]) > 0.5) return false;
  if (Math.abs(box[2] - prior.box[2]) > 0.5 || Math.abs(box[3] - prior.box[3]) > 0.5) return false;
  for (let up: Element | null = place[0]; up; up = up.parentElement) if (all.has(up)) return false;
  return true;
}

const nameOf = (element: Element) => element.getAttribute("data-layout") || null;

function timingOf(options: AnimateOptions): TimingOptions {
  return ["duration", "ease", "bounce", "stiffness"].some((key) => key in options)
    ? options
    : { duration: 0.65, bounce: 0.12 };
}

function parentIn(item: Item, items: Map<Element, Item>) {
  for (let up = item.element.parentElement; up; up = up.parentElement) {
    const found = items.get(up);
    if (found) return found.fixed === item.fixed ? found : null;
  }
  return null;
}

function boxAt(item: Item, time: number): Box {
  if (time < item.delay) return item.coast?.(Math.max(0, time)) ?? item.from;
  return item.tracks.map((track) => track.at(time - item.delay).value) as Box;
}

function linear({ a, b, c, d }: DOMMatrix) {
  return new DOMMatrix([a, b, c, d, 0, 0]);
}

function independent(style: CSSStyleDeclaration) {
  let matrix = new DOMMatrix();
  const angle = style.rotate.endsWith("deg") && !style.rotate.includes(" ") ? parseFloat(style.rotate) : 0;
  if (angle) matrix = matrix.rotate(angle);
  if (style.scale && style.scale !== "none") {
    const [x = 1, y = x] = style.scale.split(" ").map(parseFloat);
    matrix = matrix.scale(x, y);
  }
  return matrix;
}

const transformOf = (style: CSSStyleDeclaration) =>
  style.transform && style.transform !== "none" ? new DOMMatrix(style.transform) : new DOMMatrix();

function above(element: Element, cache: Map<Element, DOMMatrix>): DOMMatrix {
  const parent = element.parentElement;
  if (!parent) return new DOMMatrix();
  let found = cache.get(parent);
  if (!found) {
    const style = getComputedStyle(parent);
    found = linear(above(parent, cache).multiply(independent(style)).multiply(transformOf(style)));
    cache.set(parent, found);
  }
  return found;
}

function frameOf(item: Item, style: CSSStyleDeclaration, cache: Map<Element, DOMMatrix>) {
  const [x, y, width, height] = item.to;
  const local = item.element as HTMLElement;
  const [originX = 0, originY = 0] = style.transformOrigin.split(" ").map(parseFloat);
  const outer = linear(above(item.element, cache).multiply(independent(style)));
  const middle = transformOf(style).transformPoint({
    x: (local.offsetWidth ?? width) / 2 - originX,
    y: (local.offsetHeight ?? height) / 2 - originY,
  });
  const shifted = outer.transformPoint(middle);
  return new DOMMatrix([
    outer.a,
    outer.b,
    outer.c,
    outer.d,
    x + width / 2 - shifted.x,
    y + height / 2 - shifted.y,
  ]);
}

function effect(item: Item, time: number) {
  const [x, y, width, height] = boxAt(item, time);
  const scaleX = Math.max(0.001, width / item.to[2]);
  const scaleY = Math.max(0.001, height / item.to[3]);
  return new DOMMatrix([scaleX, 0, 0, scaleY, x - scaleX * item.to[0], y - scaleY * item.to[1]]);
}

function keyframesOf(
  item: Item,
  parent: Item | null,
  duration: number,
  count: number,
  cache: Map<Element, DOMMatrix>,
) {
  const style = getComputedStyle(item.element);
  const own = style.transform === "none" ? "" : ` ${style.transform}`;
  const space = frameOf(item, style, cache);
  const back = space.inverse();
  if (!Number.isFinite(back.a)) return null;
  const radii = CORNERS.map((corner) => {
    const value = style[corner];
    if (value.includes("%")) return null;
    const [x = 0, y = x] = value.split(" ").map(parseFloat);
    return x > 0 || y > 0 ? { corner, x, y } : null;
  }).filter((radius) => radius !== null);
  let changes = false;

  const frames = Array.from({ length: count + 1 }, (_, i) => {
    const time = (duration * i) / count;
    const whole = effect(item, time);
    const relative = parent ? effect(parent, time).inverse().multiply(whole) : whole;
    const { a, b, c, d, e, f } = back.multiply(relative).multiply(space);

    if (
      Math.abs(e) > 0.5 ||
      Math.abs(f) > 0.5 ||
      Math.abs(a - 1) > 0.001 ||
      Math.abs(d - 1) > 0.001 ||
      Math.abs(b) > 0.001 ||
      Math.abs(c) > 0.001
    )
      changes = true;

    const frame: Record<string, string> = {
      transform: `matrix(${[a, b, c, d, e, f].map(round).join(", ")})${own}`,
    };
    for (const radius of radii)
      frame[radius.corner] = `${round(radius.x / whole.a)}px ${round(radius.y / whole.d)}px`;
    return frame;
  });

  return changes ? frames : null;
}

function play(item: Item, frames: Keyframe[], duration: number): Controls {
  const { element } = item;
  const { promise, resolve } = deferred();
  const animation = element.animate(frames, { duration: duration * 1000, fill: "both" });
  let over = false;
  let stopped = false;

  const end = (outcome: Outcome) => {
    if (over) return;
    over = true;
    animation.cancel();
    if (flights.get(element) === flight) flights.delete(element);
    resolve(outcome);
  };

  const pace = () => (stopped || animation.playState === "paused" ? 0 : animation.playbackRate);

  const flight: Flight = {
    velocity() {
      const time = Number(animation.currentTime ?? 0) / 1000 - item.delay;
      if (time < 0 || stopped || animation.playState === "finished") return still();
      return item.tracks.map((track) => track.at(time).velocity * animation.playbackRate) as Box;
    },
    ahead() {
      const time = Math.max(0, Number(animation.currentTime ?? 0) / 1000);
      const rate = pace();
      const here = boxAt(item, time);
      return (after) =>
        boxAt(item, Math.max(0, time + rate * after)).map((value, i) => value - here[i]!) as Box;
    },
    held: () => pace() === 0,
    release: () => end("stopped"),
    hold() {
      if (over || stopped || animation.playbackRate <= 0) return null;
      const time = animation.currentTime;
      animation.currentTime = duration * 1000;
      return () => {
        animation.currentTime = time;
      };
    },
  };

  flights.set(element, flight);
  animation.onfinish = () => {
    if (animation.playbackRate < 0) resolve("finished");
    else end("finished");
  };
  animation.oncancel = () => end("cancelled");

  return {
    play() {
      if (!over && !stopped) animation.play();
    },
    pause() {
      if (!over) animation.pause();
    },
    reverse() {
      if (over || stopped) return;
      animation.playbackRate = -animation.playbackRate;
      animation.play();
    },
    stop() {
      if (over || stopped) return;
      stopped = true;
      animation.pause();
      resolve("stopped");
    },
    cancel: () => end("cancelled"),
    get time() {
      return Number(animation.currentTime ?? 0) / 1000;
    },
    set time(value) {
      assertTime(value);
      if (!over) animation.currentTime = Math.max(0, value) * 1000;
    },
    get speed() {
      return animation.playbackRate;
    },
    set speed(value) {
      assertSpeed(value);
      animation.playbackRate = value;
    },
    duration,
    finished: promise,
  };
}

const sized = ({ box }: Seen) => box[2] > 0 && box[3] > 0;

function resting(elements: Element[]) {
  const restores = elements.map((element) => flights.get(element)?.hold());
  const boxes = new Map(elements.map((element) => [element, measure(element)?.box]));
  for (const restore of restores) restore?.();
  return boxes;
}

function undisturbed(now: Element[], before: Map<Element, Box | undefined>) {
  const after = resting(now);
  const changed = new Set(
    now.filter((element) => {
      const from = before.get(element);
      const to = after.get(element);
      return !from || !to || to.some((value, i) => Math.abs(value - from[i]!) > 0.5);
    }),
  );
  const kept = new Set(now.filter((element) => flights.has(element) && !changed.has(element)));
  for (const moved of changed)
    for (const element of kept)
      if (moved.contains(element) || element.contains(moved)) {
        kept.delete(element);
        changed.add(element);
      }
  return kept;
}

/** Nothing moves, so the change is already complete: tells `onUpdate` once. */
function arrived(options: AnimateOptions | undefined): Controls {
  const controls = group([]);
  if (options?.onUpdate) void controls.finished.then(() => options.onUpdate!(1));
  return controls;
}

export function snapshot(elements: () => Iterable<Element>, keep = false) {
  const old = [...elements()];
  const byElement = new Map<Element, Seen>();
  const byName = new Map<string, Seen>();
  for (const element of old) {
    const found = measure(element);
    if (!found) continue;
    const flight = flights.get(element);
    const velocity = flight?.velocity() ?? still();
    const ahead = flight?.ahead() ?? null;
    const seen = { box: found.box, velocity, ahead, held: flight?.held() ?? false, name: nameOf(element), place: placeOf(element) };
    byElement.set(element, seen);
    const named = seen.name ? byName.get(seen.name) : undefined;
    if (seen.name && (!named || sized(seen) || !sized(named))) byName.set(seen.name, seen);
  }

  const before = keep ? resting(old) : null;

  return function settle(optionsOf: (element: Element) => AnimateOptions): Controls {
    const now = [...elements()];
    const kept = before ? undisturbed(now, before) : new Set<Element>();
    for (const element of new Set([...old, ...now]))
      if (!kept.has(element)) flights.get(element)?.release();
    if (isInstant()) return arrived(now[0] && optionsOf(now[0]));
    let skipped: AnimateOptions | undefined;
    const reduced = prefersReduced();

    const items = new Map<Element, Item>();
    const all = new Set(now);
    for (const element of now) {
      const options = optionsOf(element);
      if (kept.has(element)) continue;
      if (reduced && options.reduced !== "ignore") {
        skipped ??= options;
        continue;
      }
      const timing = timingOf(options);
      const found = measure(element);
      const name = nameOf(element);
      const prior = byElement.get(element);
      const from = name && prior?.name !== name ? (byName.get(name) ?? prior) : prior;
      if (!found || !from) continue;
      if (from === prior && rides(element, prior, found.box, all)) continue;
      if (found.box[2] === 0 || found.box[3] === 0) continue;
      const sizes = element.getAttribute("data-layout-mode") !== "position";
      const start = from.box.map((value, i) =>
        i > 1 && (!sizes || value === 0) ? found.box[i]! * (sizes ? 0.25 : 1) : value,
      ) as Box;
      let moving = false;
      const tracks = found.box.map((target, i): Generator => {
        const velocity = from.held && !("bounce" in timing || "stiffness" in timing) ? 0 : from.velocity[i]!;
        if (Math.abs(start[i]! - target) <= 0.5 && Math.abs(velocity) <= 1)
          return { duration: 0, at: () => ({ value: target, velocity: 0, done: true }) };
        moving = true;
        return generator(timing, start[i]!, target, velocity);
      });
      items.set(element, {
        element,
        from: start,
        to: found.box,
        tracks,
        moving,
        fixed: found.fixed,
        delay: 0,
        options,
        coast: null,
        ahead: from.ahead,
      });
    }

    const movers = [...items.values()].filter((item) => item.moving);
    let duration = 0;
    movers.forEach((item, index) => {
      item.delay = delayOf(item.options, index, movers.length);
      const { ahead, from, delay } = item;
      if (ahead && delay > 0) {
        const coast = (time: number) => from.map((value, i) => value + ahead(time)[i]!) as Box;
        const entry = coast(delay);
        const before = coast(delay - 1 / 240);
        const timing = timingOf(item.options);
        item.coast = coast;
        item.tracks = item.to.map((target, i) =>
          generator(timing, entry[i]!, target, (entry[i]! - before[i]!) * 240),
        );
      }
      duration = Math.max(duration, delay + Math.max(...item.tracks.map((each) => each.duration)));
    });
    if (duration === 0) return arrived(skipped);

    const count = Math.max(32, Math.ceil(duration * 60));
    const cache = new Map<Element, DOMMatrix>();
    const planned = [...items.values()]
      .map((item) => ({
        item,
        frames: keyframesOf(item, parentIn(item, items), duration, count, cache),
      }))
      .filter((each) => each.frames !== null);

    const smeared = planned.flatMap(({ item }) => {
      const { element, from, to, tracks, delay, options } = item;
      const speed = (time: number) =>
        time < delay ? 0 : Math.hypot(...tracks.map((track) => track.at(time - delay).velocity));
      const travel = Math.max(...to.map((value, i) => Math.abs(value - from[i]!)));
      const timing = smearOf(element, parts(options.motionBlur).peak, speed, travel, duration);
      return timing ? [playChannel(element, timing, duration)] : [];
    });
    const controls = group([...planned.map(({ item, frames }) => play(item, frames!, duration)), ...smeared]);
    const first = planned[0]?.item;
    const watched = first ? watch(controls, { ...timingOf(first.options), ...first.options }, movers.map((item) => item.delay)) : controls;
    for (const { item } of planned)
      if (!reduced || item.options.reduced === "ignore")
        for (const effect of parts(item.options.motionBlur).effects) effect.run(item.element, watched);
    return watched;
  };
}

export function layout(root: Element, change: () => void, options: AnimateOptions = {}): Controls {
  if (typeof Element === "undefined" || !(root instanceof Element))
    throw new TypeError("motion: layout root must be an element");
  if (typeof change !== "function") throw new TypeError("motion: layout change must be a function");
  generator(timingOf(options), 0, 1);
  delayOf(options, 0, 1);
  const play = snapshot(() => tracked(root));
  change();
  return play(() => options);
}

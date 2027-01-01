import { clock } from "./clock.ts";
import { type Controls, group } from "./controls.ts";
import { playNumber } from "./frame.ts";
import { generator, type TimingOptions } from "./generators.ts";
import { plan, playChannel } from "./native.ts";
import { type MotionBlur, parts, smear } from "./smear.ts";
import { isInstant, jumpsWhenReduced, prefersReduced } from "./reduced.ts";
import { type Channel, channels, type Keyframes } from "./values.ts";

export type AnimateOptions = TimingOptions & {
  delay?: number | ((index: number, total: number) => number);
  reduced?: "respect" | "ignore";
  onUpdate?: (value: number) => void;
  motionBlur?: MotionBlur;
  properties?: Record<string, TimingOptions & { delay?: number }>;
};

export function delayOf(options: AnimateOptions, index: number, total: number) {
  const { delay = 0 } = options;
  const seconds = typeof delay === "function" ? delay(index, total) : delay;
  if (!Number.isFinite(seconds)) throw new TypeError("motion: delay must be a finite number");
  return Math.max(0, seconds);
}

function timingFor(options: AnimateOptions, property: string): AnimateOptions {
  const { properties } = options;
  if (!properties) return options;
  const own =
    property === "translate" ? (properties.x ?? properties.y) : properties[property];
  return own ? ({ delay: options.delay, reduced: options.reduced, ...own } as AnimateOptions) : options;
}

/** Reports the mean progress of the elements to `onUpdate`; `delays` holds the delay of each. */
export function watch(controls: Controls, options: AnimateOptions, delays: number[]): Controls {
  const { onUpdate } = options;
  if (!onUpdate || delays.length === 0) return controls;
  const curve = generator(options, 0, 1);
  let stop: (() => void) | null = null;
  let last = -1;
  let idle = 0;
  const halt = () => {
    stop?.();
    stop = null;
  };
  const report = () => {
    const time = controls.time;
    if (time === last) {
      if (++idle > 9) halt();
      return;
    }
    last = time;
    idle = 0;
    onUpdate(delays.reduce((sum, delay) => sum + curve.at(time - delay).value, 0) / delays.length);
  };
  const start = () => {
    idle = 0;
    stop ??= clock.add("update", report);
  };
  const { play, reverse, cancel } = controls;
  controls.play = () => (play(), start());
  controls.reverse = () => (reverse(), start());
  controls.cancel = () => {
    halt();
    cancel();
    onUpdate(0);
  };
  start();
  void controls.finished.then((outcome) => {
    halt();
    if (outcome === "finished") onUpdate(controls.speed < 0 ? 0 : 1);
  });
  return controls;
}

export type Target = Element | ArrayLike<Element>;

const isElement = (value: unknown): value is Element =>
  typeof Element !== "undefined" && value instanceof Element;

const settledChannel = (channel: Channel): Channel => ({
  ...channel,
  parts: channel.parts.map(({ carried, ...part }) =>
    carried ? { ...part, from: carried.to, to: carried.to } : part,
  ),
});

export function elements(target: Target): Element[] {
  if (isElement(target)) return [target];
  const list =
    target && typeof target === "object" && typeof target.length === "number"
      ? Array.from(target)
      : null;
  if (!list || !list.every(isElement))
    throw new TypeError("motion: target must be elements");
  return list;
}

function animateElements(target: Target, keyframes: Keyframes, options: AnimateOptions) {
  const list = elements(target);
  const still = isInstant();
  const reduced = options.reduced !== "ignore" && prefersReduced();
  const { peak, effects } = parts(options.motionBlur);
  const delays = list.map((_, i) => delayOf(options, i, list.length));
  const plans = list.flatMap((element, i) => {
    const delay = delays[i]!;
    const made = channels(element, keyframes).map((channel) => {
      const own = timingFor(options, channel.property);
      const jump = still || (reduced && jumpsWhenReduced(channel.property));
      const timing = jump
        ? plan(settledChannel(channel), { duration: 0 }, 0)
        : plan(channel, own, own === options ? delay : delayOf(own, i, list.length));
      return { element, jump, timing };
    });
    if (still || reduced || keyframes.blur !== undefined || keyframes.filter !== undefined) return made;
    const smeared = smear(element, peak, made.map(({ timing }) => timing));
    return smeared ? [...made, { element, jump: false, timing: smeared }] : made;
  });
  const total = Math.max(0, ...plans.map(({ timing }) => timing.delay + timing.duration));
  const jumps = { over: false };
  const controls = group(
    plans.map(({ element, jump, timing }) =>
      playChannel(element, timing, jump ? 0 : total, jump ? jumps : undefined),
    ),
  );
  void controls.finished.then(() => (jumps.over = true));
  const watched = watch(controls, options, delays);
  if (!reduced && !still) for (const effect of effects) for (const element of list) effect.run(element, watched);
  return watched;
}

export function animate(from: number, to: number, options?: AnimateOptions): Controls;
export function animate(target: Target, keyframes: Keyframes, options?: AnimateOptions): Controls;
export function animate(
  first: number | Target,
  second: number | Keyframes,
  options: AnimateOptions = {},
): Controls {
  if (typeof first !== "number") return animateElements(first, second as Keyframes, options);
  const to = second as number;
  const timing: AnimateOptions = isInstant() ? { duration: 0 } : options;
  return playNumber(first, generator(timing, first, to), delayOf(timing, 0, 1), options.onUpdate);
}

import { heldBlur } from "./blur.ts";
import type { Effect } from "./effects.ts";
import type { Plan } from "./native.ts";
import { running } from "./registry.ts";

const STEPS = 60;
const FULL = 80;
const FADE = 0.15;
const MOVES = new Set(["translate", "scale", "rotate"]);

export type MotionBlur = number | Effect | readonly (number | Effect)[];

export function parts(value: MotionBlur | undefined) {
  const list = value === undefined ? [] : [value].flat();
  return {
    peak: list.find((each) => typeof each === "number"),
    effects: list.filter((each): each is Effect => typeof each !== "number"),
  };
}

export function smearOf(
  element: Element,
  peak: number | undefined,
  speed: (time: number) => number,
  travel: number,
  duration: number,
): Plan | null {
  if (peak === undefined) return null;
  if (!Number.isFinite(peak) || peak < 0) throw new TypeError("motion: motionBlur must be a positive number");
  if (peak === 0 || duration === 0) return null;
  const fastest = Math.max(...Array.from({ length: STEPS + 1 }, (_, i) => speed((duration * i) / STEPS)));
  if (!(fastest > 0)) return null;
  const moving = running(element, "blur")?.read()[0];
  const rest = moving ? Number(moving.target) : heldBlur(element);
  const left = moving ? Math.max(0, Number(moving.value) - rest) : 0;
  const height = peak * Math.min(1, travel / FULL);
  const at = (time: number) => {
    const own = time <= 0 || time >= duration ? 0 : (height * speed(time)) / fastest;
    const before = left * Math.max(0, 1 - time / FADE);
    return { value: rest + Math.max(own, before), velocity: 0, done: time >= duration };
  };
  return {
    channel: { property: "blur", taken: moving !== undefined, parts: [] },
    delay: 0,
    duration,
    easing: "linear",
    sampled: true,
    tracks: [{ from: rest, to: rest, unit: "px", at }],
  };
}

export function smear(element: Element, peak: number | undefined, plans: Plan[]): Plan | null {
  const moves = plans.filter(
    (each) => MOVES.has(each.channel.property) && each.channel.parts.some((part) => part.from !== part.to),
  );
  const speed = (time: number) =>
    Math.hypot(
      ...moves.flatMap((each) =>
        each.tracks.map((track) => (time < each.delay ? 0 : track.at(time - each.delay).velocity)),
      ),
    );
  const travel = Math.max(
    0,
    ...moves.flatMap((each) =>
      each.channel.parts.map((part) =>
        each.channel.property === "translate" ? Math.abs(Number(part.to) - Number(part.from)) || 0 : FULL,
      ),
    ),
  );
  const duration = Math.max(0, ...moves.map((each) => each.delay + each.duration));
  return smearOf(element, peak, speed, travel, duration);
}

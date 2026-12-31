export type Ease =
  | readonly [number, number, number, number]
  | ((t: number) => number);

export type TweenOptions = { duration?: number; ease?: Ease };

export type SpringOptions =
  | { duration: number; bounce?: number }
  | { stiffness: number; damping: number };

export type TimingOptions = TweenOptions | SpringOptions;

export interface Sample {
  value: number;
  velocity: number;
  done: boolean;
}

export interface Generator {
  duration: number;
  at(time: number): Sample;
}

export const DURATION = 0.6;
export const EASE = [0.33, 0, 0.1, 1] as const;

export const spring = (options: SpringOptions): SpringOptions =>
  "stiffness" in options ? options : { ...options, bounce: options.bounce ?? 0 };
export const tween = (options: TweenOptions): TweenOptions => options;

export function bezier(x1: number, y1: number, x2: number, y2: number) {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;

  const x = (t: number) => ((ax * t + bx) * t + cx) * t;
  const y = (t: number) => ((ay * t + by) * t + cy) * t;
  const slope = (t: number) => (3 * ax * t + 2 * bx) * t + cx;

  function solve(target: number) {
    let t = target;
    for (let i = 0; i < 8; i++) {
      const error = x(t) - target;
      if (Math.abs(error) < 1e-6) return t;
      const d = slope(t);
      if (Math.abs(d) < 1e-6) break;
      t -= error / d;
    }
    let low = 0;
    let high = 1;
    t = target;
    for (let i = 0; i < 40; i++) {
      const at = x(t);
      if (Math.abs(at - target) < 1e-6) break;
      if (target > at) low = t;
      else high = t;
      t = (low + high) / 2;
    }
    return t;
  }

  return (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : y(solve(t)));
}

function assertFinite(...values: number[]) {
  if (!values.every(Number.isFinite))
    throw new TypeError("motion: values must be finite numbers");
}

function jump(to: number): Generator {
  return { duration: 0, at: () => ({ value: to, velocity: 0, done: true }) };
}

function tweened(options: TweenOptions, from: number, to: number, velocity: number): Generator {
  const { duration = DURATION, ease = EASE } = options;
  assertFinite(duration);
  if (duration <= 0) return jump(to);
  if (typeof ease !== "function") {
    assertFinite(...ease);
    if ([ease[0], ease[2]].some((x) => x < 0 || x > 1))
      throw new RangeError("motion: ease x values must be between 0 and 1");
  }
  const curve = typeof ease === "function" ? ease : bezier(...ease);
  const eased = (time: number) =>
    from + (to - from) * curve(Math.min(1, Math.max(0, time / duration)));
  const step = 1e-4;
  const own = velocity === 0 ? 0 : (eased(step) - from) / step;
  const surplus = velocity - Math.min(Math.max(own, Math.min(0, velocity)), Math.max(0, velocity));
  const hump = Math.min(duration, 0.4);
  const value = (time: number) =>
    eased(time) + surplus * time * (1 - Math.min(1, time / hump)) ** 3;

  return {
    duration,
    at(time) {
      if (time >= duration) return { value: to, velocity: 0, done: true };
      const t = Math.max(0, time);
      return {
        value: value(t),
        velocity: (value(t + step) - value(Math.max(0, t - step))) / (t < step ? step : 2 * step),
        done: false,
      };
    },
  };
}

const REST = 0.001;
const LONGEST = 120;

function oscillate(e: number, v: number, stiffness: number, damping: number, t: number) {
  const omega = Math.sqrt(stiffness);
  const zeta = damping / (2 * omega);

  if (Math.abs(zeta - 1) < 1e-6) {
    const decay = Math.exp(-omega * t);
    const lift = v + omega * e;
    return [(e + lift * t) * decay, (v - omega * lift * t) * decay] as const;
  }

  if (zeta < 1) {
    const a = zeta * omega;
    const wd = omega * Math.sqrt(1 - zeta * zeta);
    const decay = Math.exp(-a * t);
    const cos = Math.cos(wd * t);
    const sin = Math.sin(wd * t);
    return [
      decay * (e * cos + ((v + a * e) / wd) * sin),
      decay * (v * cos - ((a * v + stiffness * e) / wd) * sin),
    ] as const;
  }

  const root = omega * Math.sqrt(zeta * zeta - 1);
  const r1 = -zeta * omega + root;
  const r2 = -zeta * omega - root;
  const A = (v - r2 * e) / (r1 - r2);
  const B = e - A;
  const e1 = Math.exp(r1 * t);
  const e2 = Math.exp(r2 * t);
  return [A * e1 + B * e2, A * r1 * e1 + B * r2 * e2] as const;
}

function sprung(options: SpringOptions, from: number, to: number, velocity: number): Generator {
  let stiffness: number;
  let damping: number;
  if ("stiffness" in options) {
    ({ stiffness, damping } = options);
  } else {
    const { duration, bounce = 0 } = options;
    assertFinite(duration, bounce);
    if (duration <= 0) return jump(to);
    const omega = (2 * Math.PI) / duration;
    stiffness = omega ** 2;
    damping = 2 * (1 - bounce) * omega;
  }
  assertFinite(stiffness, damping);
  if (stiffness <= 0 || damping <= 0)
    throw new RangeError("motion: this spring never settles");

  const distance = Math.abs(to - from);
  const rest = distance === 0 ? REST : REST * distance;
  const state = (t: number) => oscillate(from - to, velocity, stiffness, damping, t);

  let duration = 0;
  for (let t = 0; t <= LONGEST; t += t < 20 ? 0.005 : 0.05) {
    const [offset, speed] = state(t);
    if (Math.abs(offset) > rest) duration = t + (t < 20 ? 0.005 : 0.05);
    else if (Math.hypot(offset, speed / Math.sqrt(stiffness)) <= rest) break;
  }

  return {
    duration,
    at(time) {
      if (time >= duration) return { value: to, velocity: 0, done: true };
      const [offset, speed] = state(Math.max(0, time));
      return { value: to + offset, velocity: speed, done: false };
    },
  };
}

export function generator(
  options: TimingOptions,
  from: number,
  to: number,
  velocity = 0,
): Generator {
  assertFinite(from, to, velocity);
  return "bounce" in options || "stiffness" in options
    ? sprung(options as SpringOptions, from, to, velocity)
    : tweened(options as TweenOptions, from, to, velocity);
}

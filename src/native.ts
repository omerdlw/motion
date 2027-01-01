import { blurFrames, heldBlur, holdBlur } from "./blur.ts";
import { assertSpeed, assertTime, type Controls, deferred, type Outcome } from "./controls.ts";
import { EASE, type Generator, generator, type Sample, type TimingOptions } from "./generators.ts";
import { type Carry, claim, disown, forget, owns, type Running, type State } from "./registry.ts";
import { type Channel, computed, keepInline, kebab, translation, type Value, written } from "./values.ts";

export function toLinear(curve: Generator, samples = 32): string {
  const points = Array.from(
    { length: samples + 1 },
    (_, i) => Math.round(curve.at((curve.duration * i) / samples).value * 10000) / 10000,
  );
  if (!points.every(Number.isFinite))
    throw new TypeError("motion: ease must return finite numbers");
  return `linear(${points.join(", ")})`;
}

interface Track {
  from: Value;
  to: Value;
  unit: string;
  at(time: number): Sample;
}

const NONNEGATIVE = /^(blur|width|height|min|max|padding|border.*(Width|Radius)|fontSize|lineHeight|gap|rowGap|columnGap|flexBasis)/;
const floor = (sample: Sample) => (sample.value < 0 ? { ...sample, value: 0 } : sample);

export interface Plan {
  channel: Channel;
  delay: number;
  duration: number;
  easing: string;
  tracks: Track[];
  sampled: boolean;
}

export function plan(channel: Channel, options: TimingOptions, delay: number): Plan {
  const progress = generator(options, 0, 1);
  const spring = "bounce" in options || "stiffness" in options;
  if ("ease" in options && typeof options.ease === "function") toLinear(progress);
  const coasting = delay > 0;
  const carrying = channel.parts.some((part) => part.carried || (coasting && part.coast));
  const sampled =
    channel.property === "blur" || carrying || (progress.duration > 0 && channel.parts.some((part) => part.velocity !== 0 && (spring || !part.held)));
  const lead = carrying ? delay : 0;
  let duration = 0;
  const tracks = channel.parts.map((part): Track => {
    const { from, to, unit, carried, coast } = part;
    const velocity = part.held && !spring ? 0 : part.velocity;
    if (carried) {
      duration = Math.max(duration, carried.duration);
      return { from, to, unit, at: carried.at };
    }
    const numeric = typeof from === "number" && typeof to === "number";
    const drift = coasting && coast && typeof to === "number" ? coast : null;
    const entry = drift?.at(delay);
    const own = entry
      ? generator(options, entry.value, to as number, entry.velocity)
      : sampled && numeric
        ? generator(options, from, to, velocity)
        : null;
    duration = Math.max(duration, lead + (own ?? progress).duration);
    const floored = numeric && NONNEGATIVE.test(channel.property);
    return {
      from,
      to,
      unit,
      at: floored ? (time) => floor(at(time)) : at,
    };

    function at(time: number): Sample {
        if (time < lead) {
          if (drift) return { ...drift.at(Math.max(0, time)), done: false };
          return { value: numeric ? from : 0, velocity: 0, done: false };
        }
        if (own) return own.at(time - lead);
        const sample = progress.at(time - lead);
        if (!numeric) return sample;
        return {
          value: (from as number) + ((to as number) - (from as number)) * sample.value,
          velocity: ((to as number) - (from as number)) * sample.velocity,
          done: sample.done,
        };
    }
  });
  const ease = "ease" in options ? options.ease : undefined;
  const easing =
    sampled || duration === 0
      ? "linear"
      : !spring && typeof ease !== "function"
        ? `cubic-bezier(${(ease ?? EASE).join(", ")})`
        : toLinear(progress, Math.max(32, Math.ceil(duration * 60)));
  return { channel, delay: carrying ? 0 : delay, duration, easing, tracks, sampled };
}

function between(track: Track, progress: number): string {
  const from = written(track.from, track.unit);
  const to = written(track.to, track.unit);
  if (progress === 0) return from;
  if (progress === 1) return to;
  return `calc(${from} + (${to} - ${from}) * ${Math.round(progress * 10000) / 10000})`;
}

function keepBlur(element: Element) {
  const value = heldBlur(element);
  return () => holdBlur(element, value);
}

export function playChannel(
  element: Element,
  timing: Plan,
  total: number,
  jumped?: { over: boolean },
): Controls {
  const { channel, delay, duration, easing, tracks, sampled } = timing;
  const { property } = channel;
  const { promise, resolve } = deferred();
  const style = (element as HTMLElement).style;
  const frame = (values: string[]) => ({ [property]: values.join(" ") });
  const count = Math.max(32, Math.ceil(duration * 60));
  const keyframes = sampled
    ? Array.from({ length: count + 1 }, (_, i) =>
        frame(
          tracks.map((track) => {
            const { value } = track.at((duration * i) / count);
            return typeof track.from === "number" && typeof track.to === "number"
              ? written(value, track.unit)
              : between(track, value);
          }),
        ),
      )
    : (["from", "to"] as const).map((end) =>
        frame(tracks.map((track) => written(track[end], track.unit))),
      );
  const blurry = property === "blur";
  const restoreInline = channel.taken ? null : blurry ? keepBlur(element) : keepInline(style, property);
  const first = keyframes[0]![property]!;
  const last = keyframes.at(-1)![property]!;
  let animation: Animation | null = null;
  let speed = 1;
  let settled = 0;
  let dead = false;
  let claimed = false;

  const write = (value: string) => {
    if (!blurry) return void style.setProperty(kebab(property), value);
    drop();
    holdBlur(element, parseFloat(value));
  };
  const now = () => (animation ? Number(animation.currentTime ?? 0) / 1000 : settled);

  function carry(track: Track, from: number, to: number, t: number): Carry {
    const rate = pace();
    if (rate === 0) {
      const value = t < 0 ? from : track.at(t).value;
      return { duration: 0, to: value, at: () => ({ value, velocity: 0, done: true }) };
    }
    return {
      duration: Math.max(0, rate > 0 ? (duration - t) / rate : t / -rate),
      to: rate > 0 ? to : from,
      at(time) {
        const then = t + rate * time;
        if (then < 0) return { value: from, velocity: 0, done: false };
        const sample = track.at(then);
        return { value: sample.value, velocity: sample.velocity * rate, done: sample.done };
      },
    };
  }

  const pace = () => (animation?.playState === "paused" ? 0 : speed);

  function state(): State[] {
    const t = now() - delay;
    return tracks.map((track, i) => {
      const { from, to, unit } = track;
      if (typeof from !== "number" || typeof to !== "number") {
        const live = tracks.length > 1 ? translation(element)[i]! : computed(element, property);
        return { value: t <= 0 ? from : t >= duration ? to : live, velocity: 0, target: to, unit };
      }
      const rest = from === to && track.at(t).velocity === 0 ? undefined : carry(track, from, to, t);
      if (t < 0) return { value: from, velocity: 0, target: to, unit, rest };
      const sample = track.at(t);
      return { value: sample.value, velocity: sample.velocity * speed, target: to, unit, rest, held: pace() === 0 };
    });
  }

  function drop() {
    const old = animation;
    animation = null;
    old?.cancel();
  }

  function end(outcome: Outcome) {
    settled = now();
    dead = true;
    drop();
    forget(element, property, self);
    if (outcome === "cancelled") disown(element, property, self);
    resolve(outcome);
  }

  const self: Running = {
    read: state,
    release: () => end("stopped"),
  };

  function finish() {
    settled = speed < 0 ? 0 : total;
    write(speed < 0 ? first : last);
    drop();
    forget(element, property, self);
    resolve("finished");
  }

  function create(at: number) {
    if (claimed && !owns(element, property, self)) {
      dead = true;
      return;
    }
    claimed = true;
    claim(element, property, self);
    animation = element.animate(blurry ? blurFrames(element, keyframes.map((each) => each.blur!)) : keyframes, {
      delay: delay * 1000,
      duration: duration * 1000,
      endDelay: Math.max(0, total - delay - duration) * 1000,
      easing,
      fill: "both",
    });
    animation.currentTime = at * 1000;
    animation.playbackRate = speed;
    animation.onfinish = finish;
    const own = animation;
    own.oncancel = () => {
      if (animation !== own) return;
      animation = null;
      end("cancelled");
    };
  }

  const controls: Controls = {
    play() {
      if (dead) return;
      if (!animation) create(speed < 0 ? settled || total : settled >= total ? 0 : settled);
      animation?.play();
    },
    pause() {
      animation?.pause();
    },
    reverse() {
      speed = -speed;
      if (animation) animation.playbackRate = speed;
      controls.play();
    },
    stop() {
      if (dead) return;
      const here = now();
      if (animation) write(state().map((s) => written(s.value, s.unit)).join(" "));
      settled = here;
      end("stopped");
    },
    cancel() {
      if (dead || (!animation && !(jumped && !jumped.over))) return;
      if (blurry) drop();
      if (restoreInline) restoreInline();
      else write(first);
      end("cancelled");
    },
    get time() {
      return now();
    },
    set time(value) {
      assertTime(value);
      if (dead || total === 0) return;
      const at = Math.min(total, Math.max(0, value));
      if (!animation) {
        create(at);
        (animation as Animation | null)?.pause();
      } else animation.currentTime = at * 1000;
    },
    get speed() {
      return speed;
    },
    set speed(value) {
      assertSpeed(value);
      speed = value;
      if (animation) animation.playbackRate = value;
    },
    duration: total,
    finished: promise,
  };

  if (total === 0) {
    claimed = true;
    claim(element, property, self);
    finish();
  } else create(0);

  return controls;
}

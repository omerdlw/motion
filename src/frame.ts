import { clock } from "./clock.ts";
import { assertSpeed, assertTime, type Controls, deferred } from "./controls.ts";
import type { Generator } from "./generators.ts";

export function playNumber(
  from: number,
  generator: Generator,
  delay: number,
  onUpdate?: (value: number) => void,
): Controls {
  const { promise, resolve } = deferred();
  const duration = delay + generator.duration;
  let time = 0;
  let speed = 1;
  let dead = false;
  let done = false;
  let remove: (() => void) | null = null;

  const render = () =>
    onUpdate?.(time < delay ? from : generator.at(time - delay).value);
  const halt = () => {
    remove?.();
    remove = null;
  };
  const clamp = (value: number) => Math.min(duration, Math.max(0, value));

  function complete() {
    halt();
    done = true;
    resolve("finished");
  }

  function tick(delta: number) {
    time = clamp(time + delta * speed);
    try {
      render();
    } finally {
      if (speed > 0 ? time >= duration : speed < 0 && time <= 0) complete();
    }
  }

  function play() {
    if (dead || remove) return;
    if (speed > 0 && time >= duration) time = 0;
    if (speed < 0 && time <= 0) time = duration;
    remove = clock.add("update", tick);
  }

  const controls: Controls = {
    play,
    pause: halt,
    reverse() {
      speed = -speed;
      play();
    },
    stop() {
      if (dead) return;
      dead = true;
      halt();
      resolve("stopped");
    },
    cancel() {
      if (dead || (done && !remove)) return;
      dead = true;
      halt();
      time = 0;
      onUpdate?.(from);
      resolve("cancelled");
    },
    get time() {
      return time;
    },
    set time(value) {
      assertTime(value);
      if (dead) return;
      time = clamp(value);
      render();
    },
    get speed() {
      return speed;
    },
    set speed(value) {
      assertSpeed(value);
      speed = value;
    },
    duration,
    finished: promise,
  };

  if (duration === 0) {
    try {
      render();
    } finally {
      complete();
    }
  } else play();

  return controls;
}

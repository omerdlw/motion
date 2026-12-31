export type Outcome = "finished" | "cancelled" | "stopped";

export interface Controls {
  play(): void;
  pause(): void;
  reverse(): void;
  stop(): void;
  cancel(): void;
  time: number;
  speed: number;
  readonly duration: number;
  readonly finished: Promise<Outcome>;
}

export function deferred() {
  let resolve!: (outcome: Outcome) => void;
  const promise = new Promise<Outcome>((done) => (resolve = done));
  return { promise, resolve };
}

export function assertTime(value: number) {
  if (Number.isNaN(value)) throw new TypeError("motion: time must be a number");
}

export function assertSpeed(value: number) {
  if (!Number.isFinite(value)) throw new TypeError("motion: speed must be a finite number");
}

export function group(members: Controls[]): Controls {
  const finished = Promise.all(members.map((member) => member.finished)).then(
    (outcomes): Outcome =>
      outcomes.includes("cancelled")
        ? "cancelled"
        : outcomes.includes("stopped")
          ? "stopped"
          : "finished",
  );
  const each = (action: "play" | "pause" | "reverse" | "stop" | "cancel") => () => {
    for (const member of members) member[action]();
  };
  return {
    play: each("play"),
    pause: each("pause"),
    reverse: each("reverse"),
    stop: each("stop"),
    cancel: each("cancel"),
    get time() {
      return Math.max(0, ...members.map((member) => member.time));
    },
    set time(value) {
      for (const member of members) member.time = value;
    },
    get speed() {
      return members[0]?.speed ?? 1;
    },
    set speed(value) {
      for (const member of members) member.speed = value;
    },
    get duration() {
      return Math.max(0, ...members.map((member) => member.duration));
    },
    finished,
  };
}

import type { AnimateOptions } from "./animate.ts";
import type { Controls } from "./controls.ts";
import { playNumber } from "./frame.ts";
import { type Generator, generator, type SpringOptions } from "./generators.ts";
import { isInstant } from "./reduced.ts";

export interface CoastOptions {
  velocity: number;
  power?: number;
  timeConstant?: number;
}

export interface MotionValue<T extends number | string = number> {
  get(): T;
  set(next: T): void;
  jump(next: T): void;
  velocity(): number;
  stop(): void;
  isAnimating(): boolean;
  on(listener: (value: T) => void): () => void;
  animate(to: number, options?: AnimateOptions & { velocity?: number }): Controls;
  coast(options: CoastOptions): Controls;
}

type Value = number | string;

/** `value(0)` holds any number, not just zero. */
export type Widen<T> = T extends number ? number : T extends string ? string : T;

const STALE = 40;
const REST = 0.5;

let reading: Set<Signal<any>> | null = null;

class Signal<T extends Value> implements MotionValue<T> {
  protected listeners = new Set<(value: T) => void>();
  protected current: T;
  private speed = 0;
  private stamp = 0;
  private run: { controls: Controls; track: Generator; delay: number } | null = null;

  constructor(initial: T) {
    this.current = initial;
  }

  get(): T {
    reading?.add(this);
    return this.current;
  }

  protected write(next: T) {
    if (Object.is(next, this.current)) return;
    this.current = next;
    for (const listener of [...this.listeners])
      if (this.listeners.has(listener)) listener(this.current);
  }

  set(next: T) {
    const now = performance.now();
    const elapsed = now - this.stamp;
    this.speed =
      typeof next === "number" && typeof this.current === "number" && elapsed > 0 && elapsed < STALE
        ? ((next - this.current) / elapsed) * 1000
        : 0;
    this.stamp = now;
    this.write(next);
  }

  jump(next: T) {
    this.stop();
    this.write(next);
  }

  velocity() {
    if (this.run) {
      const { controls, track, delay } = this.run;
      return controls.time < delay ? 0 : track.at(controls.time - delay).velocity * controls.speed;
    }
    return performance.now() - this.stamp < STALE ? this.speed : 0;
  }

  stop() {
    const run = this.run;
    this.run = null;
    this.speed = 0;
    run?.controls.stop();
  }

  isAnimating() {
    return this.run !== null;
  }

  on(listener: (value: T) => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private play(track: Generator, delay: number): Controls {
    this.stop();
    const from = this.current as number;
    const controls = playNumber(from, track, delay, (next) => this.write(next as T));
    if (track.duration + delay > 0) {
      const run = { controls, track, delay };
      this.run = run;
      void controls.finished.then(() => {
        if (this.run === run) this.run = null;
      });
    }
    return controls;
  }

  animate(to: number, options: AnimateOptions & { velocity?: number } = {}): Controls {
    const { velocity = this.velocity(), delay = 0 } = options;
    const still = isInstant();
    const track = generator(
      still ? { duration: 0 } : options,
      this.current as number,
      to,
      velocity,
    );
    return this.play(track, still ? 0 : typeof delay === "function" ? delay(0, 1) : delay);
  }

  coast({ velocity, power = 0.8, timeConstant = 0.35 }: CoastOptions): Controls {
    const from = this.current as number;
    const amplitude = power * velocity;
    const to = from + amplitude;
    const duration =
      isInstant() || Math.abs(amplitude) <= REST
        ? 0
        : timeConstant * Math.log(Math.abs(amplitude) / REST);
    return this.play(
      {
        duration,
        at(time) {
          if (time >= duration) return { value: to, velocity: 0, done: true };
          const left = amplitude * Math.exp(-Math.max(0, time) / timeConstant);
          return { value: to - left, velocity: left / timeConstant, done: false };
        },
      },
      0,
    );
  }
}

/** Connects to its sources only while somebody listens. */
abstract class Sourced<T extends Value> extends Signal<T> {
  protected abstract connect(): void;
  protected abstract disconnect(): void;

  override on(listener: (value: T) => void) {
    if (this.listeners.size === 0) this.connect();
    const off = super.on(listener);
    return () => {
      off();
      if (this.listeners.size === 0) this.disconnect();
    };
  }
}

export class Derived<T extends Value> extends Sourced<T> {
  private sources = new Map<Signal<any>, () => void>();

  constructor(private read: () => T) {
    super(undefined as unknown as T);
  }

  override get(): T {
    reading?.add(this);
    if (this.listeners.size > 0) return this.current;
    const outer = reading;
    reading = null;
    try {
      return (this.current = this.read());
    } finally {
      reading = outer;
    }
  }

  private compute(): T {
    const outer = reading;
    const seen = new Set<Signal<any>>();
    reading = seen;
    let next: T;
    try {
      next = this.read();
    } finally {
      reading = outer;
    }
    for (const [source, off] of this.sources)
      if (!seen.has(source)) {
        off();
        this.sources.delete(source);
      }
    for (const source of seen)
      if (!this.sources.has(source)) this.sources.set(source, source.on(() => this.refresh()));
    return next;
  }

  refresh() {
    if (this.listeners.size > 0) this.write(this.compute());
  }

  protected connect() {
    this.current = this.compute();
  }

  protected disconnect() {
    for (const off of this.sources.values()) off();
    this.sources.clear();
  }
}

class Follower extends Sourced<number> {
  private off: (() => void) | null = null;

  constructor(
    private source: MotionValue<number>,
    private spring: SpringOptions,
  ) {
    super(source.get());
  }

  override get() {
    return this.listeners.size > 0 ? super.get() : (this.current = this.source.get());
  }

  protected connect() {
    this.current = this.source.get();
    this.off = this.source.on((next) => this.animate(next, this.spring));
  }

  protected disconnect() {
    this.off?.();
    this.off = null;
    this.stop();
  }
}

export function value<T extends Value>(initial: T): MotionValue<Widen<T>> {
  return new Signal(initial as Widen<T>);
}

export function derive<T extends Value>(read: () => T): MotionValue<T> & { refresh(): void } {
  return new Derived(read);
}

export function follow(source: MotionValue<number>, spring: SpringOptions): MotionValue<number> {
  return new Follower(source, spring);
}

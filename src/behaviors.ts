import { type AnimateOptions, delayOf, elements, type Target } from "./animate.ts";
import { type Controls, group } from "./controls.ts";
import { generator } from "./generators.ts";
import { appear, dispose, type Kind, layer, leave, type State } from "./stage.ts";
import { channels } from "./values.ts";

export type BehaviorOptions = AnimateOptions & { rest?: AnimateOptions };

type Listen = (on: () => void, off: () => void, element: Element) => () => void;

function listen(
  target: EventTarget,
  type: string,
  handler: (event: any) => void,
  capture = false,
) {
  target.addEventListener(type, handler, capture);
  return () => target.removeEventListener(type, handler, capture);
}

export const SOFT = { duration: 0.45, bounce: 0.2 };

export function soften(options: AnimateOptions): AnimateOptions {
  return ["duration", "ease", "bounce", "stiffness"].some((key) => key in options)
    ? options
    : ({ ...SOFT, ...options } as AnimateOptions);
}

export function validate(options: AnimateOptions) {
  generator(options, 0, 1);
  delayOf(options, 0, 1);
}

function behave(kind: Kind, wire: Listen) {
  return (target: Target, state: State, options: BehaviorOptions = {}) => {
    const list = elements(target);
    for (const element of list) channels(element, state);
    const { rest, ...own } = options;
    const timing = soften(own as AnimateOptions);
    for (const each of [timing, rest && soften(rest)]) if (each) validate(each);
    const cleanups = list.map((element, index) => {
      const token = {};
      const at = (given: AnimateOptions) =>
        ({ ...given, delay: delayOf(given, index, list.length) }) as AnimateOptions;
      const on = () => layer(element, token, kind, state, at(timing));
      const off = () => layer(element, token, kind, null, at(rest ? soften(rest) : timing));
      const unwire = wire(on, off, element);
      return () => {
        unwire();
        off();
      };
    });
    return () => {
      for (const cleanup of cleanups) cleanup();
    };
  };
}

export const wireHover: Listen = (on, off, element) => {
  const stops = [
    listen(element, "pointerenter", (event: PointerEvent) => {
      if (event.pointerType !== "touch") on();
    }),
    listen(element, "pointerleave", off),
  ];
  return () => stops.forEach((stop) => stop());
};

export const hover = behave("hover", wireHover);

const PRESS_KEYS = new Set(["Enter", " "]);

export const wirePress: Listen = (on, off, element) => {
  let releases: (() => void)[] = [];
  let pointer: number | null = null;
  const lifted = (event: PointerEvent) => {
    if (pointer === null || event.pointerId === pointer) release();
  };
  const release = () => {
    pointer = null;
    releases.forEach((stop) => stop());
    releases = [];
    off();
  };
  const start = () => {
    if (releases.length > 0) return;
    releases = [
      listen(window, "pointerup", lifted, true),
      listen(window, "pointercancel", lifted, true),
      listen(window, "blur", release),
    ];
    on();
  };
  const stops = [
    listen(element, "pointerdown", (event: PointerEvent) => {
      if (event.button !== 0 || !event.isPrimary) return;
      if (releases.length === 0) pointer = event.pointerId;
      start();
    }),
    listen(element, "keydown", (event: KeyboardEvent) => {
      if (event.target === element && !event.repeat && PRESS_KEYS.has(event.key)) start();
    }),
    listen(element, "keyup", (event: KeyboardEvent) => {
      if (PRESS_KEYS.has(event.key)) release();
    }),
    listen(element, "blur", release),
  ];
  return () => {
    stops.forEach((stop) => stop());
    releases.forEach((stop) => stop());
    releases = [];
  };
};

export const press = behave("press", wirePress);

export function enter(target: Target, from: State, options: AnimateOptions = {}): Controls {
  const list = elements(target);
  for (const element of list) channels(element, from);
  const delays = list.map((_, index) => delayOf(options, index, list.length));
  return group(
    list.map((element, index) =>
      appear(element, from, { ...options, delay: delays[index] } as AnimateOptions),
    ),
  );
}

export function exit(
  target: Target,
  to: State,
  options: AnimateOptions & { remove?: boolean } = {},
): Promise<void> {
  const list = elements(target);
  for (const element of list) channels(element, to);
  const { remove = true, ...timing } = options;
  const delays = list.map((_, index) =>
    delayOf(timing as AnimateOptions, index, list.length),
  );
  const leaving = list.map((element, index) =>
    leave(element, to, { ...timing, delay: delays[index] } as AnimateOptions).then((result) => {
      if (result !== "left" || !remove) return;
      element.remove();
      dispose(element);
    }),
  );
  return Promise.all(leaving).then(() => undefined);
}

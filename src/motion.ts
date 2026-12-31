import { animate, type AnimateOptions, type Target } from "./animate.ts";
import { type BehaviorOptions, enter, exit, hover, press } from "./behaviors.ts";
import type { Controls } from "./controls.ts";
import type { TimingOptions } from "./generators.ts";
import type { State } from "./stage.ts";
import { makeRecipe } from "./recipe.ts";
import type { Keyframes } from "./values.ts";

export function createMotion(defaults: TimingOptions = {}) {
  const timed = (options: object = {}): AnimateOptions => {
    if ("ease" in options || "bounce" in options || "stiffness" in options)
      return options as AnimateOptions;
    if ("duration" in options && "stiffness" in defaults)
      return { bounce: 0, ...options } as AnimateOptions;
    return { ...defaults, ...options } as AnimateOptions;
  };

  const behaving = ({ rest, ...options }: BehaviorOptions = {}): BehaviorOptions => ({
    ...timed(options),
    rest: rest && timed(rest),
  });

  function move(from: number, to: number, options?: AnimateOptions): Controls;
  function move(target: Target, keyframes: Keyframes, options?: AnimateOptions): Controls;
  function move(first: any, second: any, options?: AnimateOptions): Controls {
    return animate(first, second, timed(options));
  }

  return {
    animate: move,
    hover: (target: Target, state: State, options?: BehaviorOptions) =>
      hover(target, state, behaving(options)),
    press: (target: Target, state: State, options?: BehaviorOptions) =>
      press(target, state, behaving(options)),
    enter: (target: Target, from: State, options?: AnimateOptions) =>
      enter(target, from, timed(options)),
    exit: (target: Target, to: State, options?: AnimateOptions & { remove?: boolean }) =>
      exit(target, to, timed(options)),
    recipe: makeRecipe(timed),
  };
}

export const recipe = makeRecipe((options) => options ?? {});

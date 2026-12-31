export { animate, type AnimateOptions, type Target } from "./animate.ts";
export type { Controls, Outcome } from "./controls.ts";
export type { Effect } from "./effects.ts";
export type { MotionBlur } from "./smear.ts";
export {
  type Ease,
  type Generator,
  bezier,
  generator,
  type Sample,
  spring,
  type SpringOptions,
  type TimingOptions,
  tween,
  type TweenOptions,
} from "./generators.ts";
export { toLinear } from "./native.ts";
export type { Keyframes, Value } from "./values.ts";
export { toCssVars } from "./css.ts";
export { type BehaviorOptions, enter, exit, hover, press } from "./behaviors.ts";
export type { State } from "./stage.ts";
export { createMotion, recipe } from "./motion.ts";
export type { Bound, Look, Moves, Recipe } from "./recipe.ts";
export { frame } from "./clock.ts";
export { configure, type MotionConfig } from "./reduced.ts";

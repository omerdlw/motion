import { EASE, generator, type TimingOptions } from "./generators.ts";
import { toLinear } from "./native.ts";

export function toCssVars(set: Record<string, TimingOptions>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(set).flatMap(([name, options]) => {
      const curve = generator(options, 0, 1);
      const spring = "bounce" in options || "stiffness" in options;
      const ease = "ease" in options ? options.ease : undefined;
      const value =
        spring || typeof ease === "function"
          ? toLinear(curve, Math.max(32, Math.ceil(curve.duration * 60)))
          : `cubic-bezier(${(ease ?? EASE).join(", ")})`;
      return [
        [`--${name}-duration`, `${Math.round(curve.duration * 1000)}ms`],
        [`--${name}-ease`, value],
      ];
    }),
  );
}

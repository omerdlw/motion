const JUMPS = new Set([
  "blur",
  "translate",
  "scale",
  "rotate",
  "width",
  "height",
  "top",
  "left",
  "right",
  "bottom",
  "inset",
  "transform",
  "margin",
  "marginTop",
  "marginRight",
  "marginBottom",
  "marginLeft",
  "padding",
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
  "minWidth",
  "maxWidth",
  "minHeight",
  "maxHeight",
  "flexBasis",
]);

export const jumpsWhenReduced = (property: string) => JUMPS.has(property);

export interface MotionConfig {
  reduced?: "user" | "always" | "never";
  instant?: boolean;
}

const QUERY = "(prefers-reduced-motion: reduce)";
const config: Required<MotionConfig> = { reduced: "user", instant: false };
const watchers = new Set<() => void>();

export function configure(next: MotionConfig): void {
  const { reduced = config.reduced, instant = config.instant } = next;
  if (reduced === config.reduced && instant === config.instant) return;
  Object.assign(config, { reduced, instant });
  for (const watcher of watchers) watcher();
}

export function watchReduced(changed: () => void): () => void {
  const system = typeof matchMedia === "function" ? matchMedia(QUERY) : null;
  watchers.add(changed);
  system?.addEventListener?.("change", changed);
  return () => {
    watchers.delete(changed);
    system?.removeEventListener?.("change", changed);
  };
}

export const prefersReduced = () =>
  config.reduced === "user"
    ? typeof matchMedia === "function" && matchMedia(QUERY).matches
    : config.reduced === "always";

export const isInstant = () =>
  config.instant ||
  typeof Element === "undefined" ||
  typeof Element.prototype.animate !== "function";

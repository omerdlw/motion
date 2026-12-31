import { heldBlur } from "./blur.ts";
import { type Carry, running, type State } from "./registry.ts";

export type Value = number | string;
export type Keyframes = Record<string, Value | readonly [Value, Value]>;

export interface Part {
  from: Value;
  to: Value;
  unit: string;
  velocity: number;
  carried?: Carry;
  coast?: Carry;
  held?: boolean;
}

export interface Channel {
  taken: boolean;
  property: string;
  parts: Part[];
}

const UNITLESS = new Set([
  "opacity",
  "scale",
  "zIndex",
  "flexGrow",
  "flexShrink",
  "fontWeight",
  "lineHeight",
  "order",
  "fillOpacity",
  "strokeOpacity",
  "stopOpacity",
  "floodOpacity",
  "strokeMiterlimit",
  "aspectRatio",
  "columnCount",
  "orphans",
  "widows",
  "zoom",
]);
const NUMBER = /^(-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)([a-z%]*)$/i;

export const kebab = (property: string) =>
  property.startsWith("--") ? property : property.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

const camel = (property: string) =>
  property.startsWith("--")
    ? property
    : property.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

function assertStyle(property: string, value: string) {
  if (property.startsWith("--") || CSS.supports(kebab(property), value)) return;
  throw new TypeError(`motion: invalid value "${value}" for "${property}"`);
}

function checked(property: string, made: Part): Part {
  assertStyle(property, written(made.from, made.unit));
  assertStyle(property, written(made.to, made.unit));
  return made;
}

export function defaultUnit(property: string) {
  if (property === "rotate") return "deg";
  return UNITLESS.has(property) || property.startsWith("--") ? "" : "px";
}

function measure(value: Value, unit: string): [number, string] | null {
  if (typeof value === "number") return [value, unit];
  const match = NUMBER.exec(value.trim());
  return match ? [Number(match[1]), match[2]!] : null;
}

function assertValue(value: unknown, property: string): asserts value is Value {
  if (typeof value === "string" || Number.isFinite(value)) return;
  throw new TypeError(`motion: invalid value for "${property}"`);
}

export function part(property: string, from: Value, to: Value, velocity = 0): Part {
  assertValue(from, property);
  assertValue(to, property);
  const fallback = defaultUnit(property);
  const a = measure(from, fallback);
  const b = measure(to, fallback);
  if (a && b && (a[1] === b[1] || a[0] === 0))
    return { from: a[0], to: b[0], unit: b[1], velocity };
  return {
    from: typeof from === "number" ? `${from}${fallback}` : from,
    to: typeof to === "number" ? `${to}${fallback}` : to,
    unit: "",
    velocity: 0,
  };
}

export const written = (value: Value, unit: string) =>
  typeof value === "number" ? `${Math.round(value * 10000) / 10000}${unit}` : value;

export function keepInline(style: CSSStyleDeclaration, property: string) {
  const name = kebab(property);
  const own = [style.getPropertyValue(name), style.getPropertyPriority(name)] as const;
  const probe = document.createElement("div").style;
  probe.setProperty(name, "inherit");
  const longhands = own[0]
    ? []
    : Array.from(probe)
        .filter((each) => each !== name)
        .map((each) => [each, style.getPropertyValue(each), style.getPropertyPriority(each)] as const);
  return () => {
    style.setProperty(name, own[0], own[1]);
    for (const [each, value, priority] of longhands) style.setProperty(each, value, priority);
  };
}

export function computed(element: Element, property: string): string {
  return getComputedStyle(element).getPropertyValue(kebab(property)).trim();
}

const AXES = ["x", "y"] as const;
const NEUTRAL: Record<string, number> = { opacity: 1, scale: 1, rotate: 0 };

export function translation(element: Element): [string, string] {
  const value = computed(element, "translate");
  const [x = "0px", y = "0px"] = value && value !== "none" ? value.split(/ (?![^(]*\))/) : [];
  return [x, y];
}

function currentValue(element: Element, property: string, to: Value): Value {
  const value = computed(element, property);
  if (value && value !== "none") return value;
  if (property === "filter") return "none";
  return NEUTRAL[property] ?? to;
}

function ends(value: Value | readonly [Value, Value], property: string) {
  if (Array.isArray(value) && value.length !== 2)
    throw new TypeError(`motion: "${property}" takes one value or a [from, to] pair`);
  const [from, to] = Array.isArray(value)
    ? (value as readonly [Value, Value])
    : [undefined, value as Value];
  assertValue(to, property);
  return { from, to };
}

function fromState(property: string, state: State, to: Value): Part {
  const from = typeof state.value === "number" ? written(state.value, state.unit) : state.value;
  const made = part(property, from, to, state.velocity);
  if (typeof state.value === "number" && made.unit !== state.unit) return { ...made, velocity: 0 };
  return { ...made, coast: state.rest, held: state.held };
}

function untouched(axis: string, state: State): Part {
  if (!state.rest || typeof state.value !== "number")
    return fromState(axis, state, written(state.target, state.unit));
  const { value, velocity, unit, rest } = state;
  return { from: value, to: rest.to, unit, velocity, carried: rest };
}

function unitless(element: Element, from: Value, to: Value): Value {
  const pixels = typeof from === "string" && from.endsWith("px") ? parseFloat(from) : null;
  if (pixels === null || typeof to !== "number") return from;
  return pixels / parseFloat(computed(element, "fontSize"));
}

function radius(value: Value): number {
  const found = measure(value, "px");
  if (found && found[0] >= 0 && found[1] === "px") return found[0];
  throw new TypeError(`motion: invalid value "${value}" for "blur"`);
}

function blurred(element: Element, value: Value | readonly [Value, Value]): Channel {
  const { from, to } = ends(value, "blur");
  const current = running(element, "blur");
  const state = from === undefined ? current?.read()[0] : undefined;
  const goal = radius(to);
  const made: Part = state
    ? { from: state.value, to: goal, unit: "px", velocity: state.velocity, coast: state.rest, held: state.held }
    : { from: from === undefined ? heldBlur(element) : radius(from), to: goal, unit: "px", velocity: 0 };
  return { property: "blur", taken: current !== undefined, parts: [made] };
}

export function channels(element: Element, keyframes: Keyframes): Channel[] {
  const { x, y, blur, ...others } = keyframes;
  if (blur !== undefined && others.filter !== undefined)
    throw new TypeError("motion: filter with blur");
  if (others.translate !== undefined && (x !== undefined || y !== undefined))
    throw new TypeError("motion: translate with x/y");
  const result: Channel[] = Object.entries(others).map(([key, value]) => {
    const property = camel(key);
    const { from, to } = ends(value, property);
    const current = running(element, property);
    const state = from === undefined ? current?.read()[0] : undefined;
    const made = state
      ? fromState(property, state, to)
      : part(
          property,
          property === "lineHeight"
            ? unitless(element, from ?? currentValue(element, property, to), to)
            : (from ?? currentValue(element, property, to)),
          to,
        );
    return { property, taken: current !== undefined, parts: [checked(property, made)] };
  });
  if (blur !== undefined) result.push(blurred(element, blur));
  if (x === undefined && y === undefined) return result;
  const current = running(element, "translate");
  const moving = current?.read();
  const here = translation(element);
  const parts = [x, y].map((value, i) => {
    const axis = AXES[i]!;
    const state = moving?.[i];
    if (value === undefined) return state ? untouched(axis, state) : part(axis, here[i]!, here[i]!);
    const { from, to } = ends(value, axis);
    const made =
      from === undefined && state
        ? fromState(axis, state, to)
        : part(axis, from ?? (state ? written(state.value, state.unit) : here[i]!), to);
    assertStyle("translate", written(made.to, made.unit));
    return made;
  });
  return [...result, { property: "translate", taken: current !== undefined, parts }];
}

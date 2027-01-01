import { animate, type AnimateOptions } from "./animate.ts";
import { heldBlur, holdBlur } from "./blur.ts";
import { type Controls, group, type Outcome } from "./controls.ts";
import { running } from "./registry.ts";
import { computed, keepInline, kebab, translation, type Value, written } from "./values.ts";

export type State = Record<string, Value>;
export type Kind = "state" | "view" | "hover" | "press";
export type Result = "left" | "returned" | "stayed";

interface Departure {
  state: State;
  flight: Promise<Outcome>;
  result: Promise<Result>;
}

interface Stage {
  layers: Map<object, { kind: Kind; state: State }>;
  base: Map<string, Value>;
  target: Map<string, Value>;
  saved: Map<string, () => void>;
  gone: Departure | null;
  pending: number;
}

const stages = new WeakMap<Element, Stage>();

function stageOf(element: Element) {
  let stage = stages.get(element);
  if (!stage) {
    stage = {
      layers: new Map(),
      base: new Map(),
      target: new Map(),
      saved: new Map(),
      gone: null,
      pending: 0,
    };
    stages.set(element, stage);
  }
  return stage;
}

const AXES = ["x", "y"];
const styleOf = (key: string) => (AXES.includes(key) ? "translate" : key);
const inline = (element: Element) => (element as HTMLElement).style;

function restValue(element: Element, key: string): Value {
  const axis = AXES.indexOf(key);
  const moving = running(element, styleOf(key))?.read()[Math.max(0, axis)];
  if (moving) return written(moving.target, moving.unit);
  if (axis >= 0) return translation(element)[axis as 0 | 1];
  if (key === "blur") return heldBlur(element);
  const value = computed(element, key);
  if (key === "scale") return value && value !== "none" ? value : 1;
  if (key === "rotate") return value && value !== "none" ? value : "0deg";
  return value || (key === "opacity" ? 1 : "none");
}

function capture(element: Element, stage: Stage, keys: string[]) {
  const all = keys.some((key) => AXES.includes(key)) ? [...keys, ...AXES] : keys;
  for (const key of all) {
    if (stage.base.has(key)) continue;
    const property = styleOf(key);
    if (!stage.saved.has(property)) {
      const moving = running(element, property)?.read();
      const style = inline(element);
      if (property === "blur") {
        const value = moving ? Number(moving[0]!.target) : heldBlur(element);
        stage.saved.set(property, () => holdBlur(element, value));
      } else if (moving) {
        const value = moving.map((part) => written(part.target, part.unit)).join(" ");
        const priority = style.getPropertyPriority(kebab(property));
        stage.saved.set(property, () => style.setProperty(kebab(property), value, priority));
      } else stage.saved.set(property, keepInline(style, property));
    }
    stage.base.set(key, restValue(element, key));
  }
}

function normalized(property: string, value: string) {
  const probe = document.createElement("div").style;
  probe.setProperty(kebab(property), value);
  return probe.getPropertyValue(kebab(property));
}

function restore(element: Element, stage: Stage, forced = false) {
  const style = inline(element);
  for (const [property, putBack] of stage.saved) {
    if (running(element, property)) continue;
    if (property === "blur") {
      if (forced || heldBlur(element) === Number(stage.base.get(property))) putBack();
      continue;
    }
    const rest =
      property === "translate"
        ? AXES.map((axis) => String(stage.base.get(axis))).join(" ")
        : String(stage.base.get(property));
    if (forced || style.getPropertyValue(kebab(property)) === normalized(property, rest))
      putBack();
  }
}

function settle(element: Element, stage: Stage) {
  if (stage.pending > 0 || stage.gone || stage.layers.size > 0) return;
  if (stages.get(element) !== stage) return;
  restore(element, stage);
  stages.delete(element);
}

function wanted(stage: Stage): State {
  if (stage.gone) return { ...Object.fromEntries(stage.target), ...stage.gone.state };
  const active = [...stage.layers.values()];
  return Object.assign(
    {},
    ...active.filter((each) => each.kind === "state").map((each) => each.state),
    ...active.filter((each) => each.kind === "view").map((each) => each.state),
    ...active.filter((each) => each.kind === "hover").map((each) => each.state),
    ...active.filter((each) => each.kind === "press").map((each) => each.state),
  );
}

function apply(
  element: Element,
  stage: Stage,
  options: AnimateOptions,
  from?: State,
): Controls | null {
  const look = wanted(stage);
  const changed: Record<string, Value | [Value, Value]> = {};
  const next = new Map<string, Value>();
  for (const [key, base] of stage.base) {
    const value = look[key] ?? base;
    if (from && key in from) changed[key] = [from[key]!, value];
    else if (value !== (stage.target.get(key) ?? base)) changed[key] = value;
    next.set(key, value);
  }
  const controls = Object.keys(changed).length > 0 ? animate(element, changed, options) : null;
  stage.target = next;
  if (controls) {
    stage.pending += 1;
    void controls.finished.then(() => {
      stage.pending -= 1;
      settle(element, stage);
    });
  }
  return controls;
}

export function layer(
  element: Element,
  token: object,
  kind: Kind,
  state: State | null,
  options: AnimateOptions,
) {
  if (!state && !stages.get(element)?.layers.has(token)) return;
  const stage = stageOf(element);
  if (state) {
    capture(element, stage, Object.keys(state));
    stage.layers.set(token, { kind, state });
  } else stage.layers.delete(token);
  if (!apply(element, stage, options)) settle(element, stage);
}

/** The look an element holds; `from` is where it starts the first time. */
export function hold(
  element: Element,
  token: object,
  state: State,
  options: AnimateOptions,
  from?: State,
): Controls | null {
  const stage = stageOf(element);
  capture(element, stage, [...Object.keys(state), ...Object.keys(from ?? {})]);
  stage.layers.set(token, { kind: "state", state });
  return apply(element, stage, options, stage.gone ? undefined : from);
}

export function appear(element: Element, from: State, options: AnimateOptions): Controls {
  const stage = stageOf(element);
  const departed = stage.gone;
  capture(element, stage, Object.keys(from));
  stage.gone = null;
  try {
    const controls = apply(element, stage, options, departed ? undefined : from);
    if (!controls) settle(element, stage);
    return controls ?? group([]);
  } catch (error) {
    stage.gone = departed;
    throw error;
  }
}

export function leave(element: Element, to: State, options: AnimateOptions): Promise<Result> {
  const stage = stageOf(element);
  const previous = stage.gone;
  capture(element, stage, Object.keys(to));
  const departure = { state: { ...previous?.state, ...to } } as Departure;
  stage.gone = departure;
  let controls: Controls | null;
  try {
    controls = apply(element, stage, options);
  } catch (error) {
    stage.gone = previous;
    settle(element, stage);
    throw error;
  }
  departure.flight = controls?.finished ?? previous?.flight ?? Promise.resolve("finished");
  departure.result = departure.flight.then((outcome): Result | Promise<Result> => {
    if (stage.gone !== departure) return stage.gone ? stage.gone.result : "returned";
    if (outcome === "finished") return "left";
    stage.gone = null;
    settle(element, stage);
    return "stayed";
  });
  return departure.result;
}

export function departed(element: Element) {
  return Boolean(stages.get(element)?.gone);
}

export function dispose(element: Element) {
  const stage = stages.get(element);
  if (!stage) return;
  restore(element, stage, true);
  stages.delete(element);
}

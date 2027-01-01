import type { Value } from "./values.ts";

export interface Carry {
  duration: number;
  to: number;
  at(time: number): { value: number; velocity: number; done: boolean };
}

export interface State {
  rest?: Carry;
  value: Value;
  velocity: number;
  target: Value;
  unit: string;
  held?: boolean;
}

export interface Running {
  read(): State[];
  release(): void;
}

const registry = new WeakMap<Element, Map<string, Running>>();
const latest = new WeakMap<Element, Map<string, Running>>();

/** Whether `own` may take the property back: nothing has claimed it since, or that claim was cancelled. */
export const owns = (element: Element, property: string, own: Running) =>
  (latest.get(element)?.get(property) ?? own) === own;

export function disown(element: Element, property: string, own: Running) {
  const last = latest.get(element);
  if (last?.get(property) === own) last.delete(property);
}

export const running = (element: Element, property: string) => registry.get(element)?.get(property);

export function claim(element: Element, property: string, next: Running) {
  let owned = registry.get(element);
  if (!owned) registry.set(element, (owned = new Map()));
  const previous = owned.get(property);
  owned.set(property, next);
  let last = latest.get(element);
  if (!last) latest.set(element, (last = new Map()));
  last.set(property, next);
  if (previous !== next) previous?.release();
}

export function forget(element: Element, property: string, own: Running) {
  const owned = registry.get(element);
  if (owned?.get(property) === own) owned.delete(property);
}

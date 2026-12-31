"use client";

import {
  Children,
  Component,
  createContext,
  type CSSProperties,
  createElement,
  type FunctionComponent,
  isValidElement,
  type JSX,
  type ReactElement,
  type ReactNode,
  type Ref,
  useCallback,
  useContext,
  useInsertionEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { AnimateOptions } from "./animate.ts";
import { snapshot } from "./layout.ts";
import { prefersReduced, watchReduced } from "./reduced.ts";
import { type Bound, type Look, makeRecipe, type Recipe } from "./recipe.ts";
import { hold, type State } from "./stage.ts";
import type { SpringOptions } from "./generators.ts";
import { derive, follow, type MotionValue, value, type Widen } from "./store.ts";
import { defaultUnit, kebab, written } from "./values.ts";

export interface MotionProps {
  /** Where it starts from; `false` mounts it where it is. */
  enter?: Look | false;
  /** The look it holds; a change animates to it. */
  animate?: Look;
  exit?: Look | ((data: unknown) => Look);
  /** A change applies `animate` again, so `onRest` is called even if the look is the same. */
  animateKey?: string;
  onRest?: (phase: "animate" | "exit") => void;
  hover?: Look;
  press?: Look;
  layout?: boolean | string;
  /** `position` moves to the new place without scaling to the new size. */
  layoutMode?: "position";
  timing?: AnimateOptions;
  motion?: Recipe;
}

/** CSS, where any property takes a value, plus the `x` and `y` of `translate`. */
export type MotionStyle = {
  [Key in keyof CSSProperties]?: CSSProperties[Key] | MotionValue<any>;
} & {
  x?: number | string | MotionValue<any>;
  y?: number | string | MotionValue<any>;
};

type Elements = {
  [Tag in keyof JSX.IntrinsicElements]: FunctionComponent<
    Omit<JSX.IntrinsicElements[Tag], "style"> & MotionProps & { style?: MotionStyle }
  >;
};

interface Presented {
  present: boolean;
  data: unknown;
  skip(): boolean;
  join(ticket: object): () => void;
  done(ticket: object): void;
  place(node: HTMLElement): () => void;
}

const Context = createContext<Presented | null>(null);
const Timing = createContext<AnimateOptions | undefined>(undefined);

const registry = new Map<Element, () => AnimateOptions | undefined>();
let pending = false;

function take() {
  if (pending || registry.size === 0) return;
  pending = true;
  const play = snapshot(() => [...registry.keys()].filter((element) => element.isConnected), true);
  queueMicrotask(() => {
    pending = false;
    play((element) => registry.get(element)?.() ?? {});
  });
}

class Measure extends Component<{ before?: () => void; children?: ReactNode }> {
  getSnapshotBeforeUpdate() {
    this.props.before?.();
    return null;
  }
  componentDidUpdate() {}
  render() {
    return this.props.children;
  }
}

export function LayoutGroup({ children, timing }: { children?: ReactNode; timing?: AnimateOptions }) {
  const outer = useContext(Timing);
  return createElement(
    Timing.Provider,
    { value: timing ?? outer },
    createElement(Measure, { before: take }, children),
  );
}

const never = () => () => {};
const no = () => false;
const yes = () => true;

function assign(ref: Ref<Element> | undefined, node: Element | null) {
  if (typeof ref === "function") return ref(node);
  if (ref) ref.current = node;
  return undefined;
}

const readable = (_: string, value: unknown) => (typeof value === "function" ? String(value) : value);

function useMotionElement(tag: string, props: MotionProps & { ref?: Ref<Element>; [key: string]: unknown }) {
  const { enter, animate: held, animateKey, exit, onRest, hover, press, layout, layoutMode, timing, motion, ref, ...rest } = props;
  const context = useContext(Context);
  const group = useContext(Timing);
  const hydrating = useSyncExternalStore(never, no, yes);
  const [skip] = useState(() => hydrating || (context?.skip() ?? false));
  const node = useRef<Element | null>(null);
  const bound = useRef<Bound | null>(null);
  const entered = useRef(skip);
  const exiting = useRef(false);
  const turn = useRef(0);
  const [ticket] = useState(() => ({}));
  const [stateToken] = useState(() => ({}));
  const applied = useRef<string | null>(null);
  const latest = useRef(0);
  const rested = useRef(onRest);
  const timings = useRef({ own: timing, group });

  useInsertionEffect(() => {
    timings.current = { own: timing, group };
    rested.current = onRest;
  });

  const definition: Recipe = {
    ...motion,
    ...(enter && !held && { enter }),
    ...(exit && { exit: typeof exit === "function" ? {} : exit }),
    ...(hover && { hover }),
    ...(press && { press }),
  };
  const moves = [definition, ...Object.values(definition.parts ?? {})];
  const animated = moves.some((each) => each.enter || each.exit || each.hover || each.press);
  const leaves = moves.some((each) => each.exit);
  const signature = JSON.stringify([definition, timing], readable);
  const holding = held && JSON.stringify([held, timing, animateKey], readable);
  const laid = layout !== undefined && layout !== false;

  const setNode = useCallback(
    (element: Element | null) => {
      node.current = element;
      if (element && laid)
        registry.set(element, () => timings.current.own ?? timings.current.group);
      const release = assign(ref, element);
      return () => {
        if (element) registry.delete(element);
        node.current = null;
        if (typeof release === "function") release();
        else assign(ref, null);
      };
    },
    [ref, laid],
  );

  useLayoutEffect(() => {
    if (bound.current) bound.current.update(definition);
    else if (animated && node.current)
      bound.current = makeRecipe((options) => options ?? timings.current.own ?? {})(definition).attach(
        node.current,
        { enter: !entered.current },
      );
    entered.current = true;
  }, [signature]);

  useLayoutEffect(() => {
    const element = node.current;
    if (!element || !held || applied.current === holding) return;
    const first = applied.current === null;
    applied.current = holding as string;
    const { timing: own, ...look } = held;
    const { timing: _, ...from } = (first && enter) || {};
    const given = own ?? timings.current.own ?? timings.current.group ?? {};
    const still = first && (skip || enter === false);
    const controls = hold(
      element,
      stateToken,
      look as State,
      still ? { duration: 0 } : given,
      still || !first || !enter ? undefined : (from as State),
    );
    const mine = ++latest.current;
    if (still) return;
    void (controls?.finished ?? Promise.resolve("finished")).then((outcome) => {
      if (outcome === "finished" && mine === latest.current && node.current) rested.current?.("animate");
    });
  }, [holding]);

  useLayoutEffect(
    () => () => {
      bound.current?.detach();
      bound.current = null;
    },
    [],
  );

  const place = context?.place;
  useLayoutEffect(() => {
    if (place && node.current instanceof HTMLElement) return place(node.current);
  }, [place]);

  const join = context?.join;
  useLayoutEffect(() => {
    if (join && leaves) return join(ticket);
  }, [join, leaves]);

  useLayoutEffect(() => {
    if (!context || !bound.current) return;
    if (!context.present) {
      if (!leaves) return;
      exiting.current = true;
      const mine = ++turn.current;
      latest.current += 1;
      if (typeof exit === "function") bound.current.update({ ...definition, exit: exit(context.data) });
      void bound.current.exit({ remove: false }).then(() => {
        if (mine !== turn.current || !exiting.current) return;
        rested.current?.("exit");
        context.done(ticket);
      });
    } else if (exiting.current) {
      exiting.current = false;
      turn.current += 1;
      bound.current.enter();
    }
  }, [context?.present]);

  const bindings = bind(rest.style as Record<string, unknown> | undefined);
  useLayoutEffect(() => {
    const element = node.current as HTMLElement | null;
    if (!element) return;
    const offs = bindings.writers.flatMap(([sources, compose]) => {
      const write = () => {
        const [property, text] = compose();
        element.style.setProperty(kebab(property), text);
      };
      write();
      return sources.map((source) => source.on(write));
    });
    return () => offs.forEach((off) => off());
  });

  return createElement(
    Measure,
    { before: laid ? take : undefined },
    createElement(tag, {
      ...rest,
      ...(rest.style !== undefined && { style: bindings.style }),
      ref: setNode,
      ...(laid && { "data-layout": typeof layout === "string" ? layout : "" }),
      ...(layoutMode && { "data-layout-mode": layoutMode }),
    }),
  );
}

const isValue = (entry: unknown): entry is MotionValue<number | string> =>
  typeof (entry as MotionValue | null)?.on === "function";

const AXES = ["x", "y"];

/** Splits off what React cannot write: values, and the x and y of `translate`. */
function bind(style: Record<string, unknown> | undefined) {
  const keys = Object.keys(style ?? {}).filter((key) => AXES.includes(key) || isValue(style![key]));
  if (!style || keys.length === 0) return { style, writers: [] as [MotionValue<any>[], () => [string, string]][] };
  const rest = { ...style };
  for (const key of keys) delete rest[key];
  const read = (key: string) => {
    const entry = style[key] ?? 0;
    const held = isValue(entry) ? entry.get() : (entry as number | string);
    return written(held, defaultUnit(key));
  };
  const writers: [MotionValue<any>[], () => [string, string]][] = [];
  const axes = keys.filter((key) => AXES.includes(key));
  if (axes.length > 0)
    writers.push([
      axes.map((key) => style[key]).filter(isValue),
      () => ["translate", `${read("x")} ${read("y")}`],
    ]);
  for (const key of keys)
    if (!AXES.includes(key))
      writers.push([[style[key] as MotionValue<any>], () => [key, read(key)]]);
  for (const [, compose] of writers) {
    const [property, text] = compose();
    rest[property] = text;
  }
  return { style: rest, writers };
}

export function useValue<T extends number | string>(initial: T): MotionValue<Widen<T>> {
  return useState(() => value(initial))[0];
}

export function useDerived<T extends number | string>(read: () => T): MotionValue<T> {
  const latest = useRef(read);
  useInsertionEffect(() => {
    latest.current = read;
  });
  const [derived] = useState(() => derive(() => latest.current()));
  useLayoutEffect(() => derived.refresh());
  return derived as MotionValue<T>;
}

export function useFollow(source: MotionValue<number>, spring: SpringOptions): MotionValue<number> {
  return useState(() => follow(source, spring))[0];
}

const made = new Map<string, FunctionComponent<any>>();

export const m = new Proxy({} as Elements, {
  get(_, tag: string) {
    let component = made.get(tag);
    if (!component) {
      component = function Motion(props: any) {
        return useMotionElement(tag, props);
      };
      component.displayName = `m.${tag}`;
      made.set(tag, component);
    }
    return component;
  },
});

export function useReducedMotion(): boolean {
  return useSyncExternalStore(watchReduced, prefersReduced, no);
}

export function useIsPresent() {
  return useContext(Context)?.present ?? true;
}

export function usePresence(): [true, null] | [boolean, () => void] {
  const context = useContext(Context);
  const [ticket] = useState(() => ({}));
  const join = context?.join;
  const done = context?.done;
  useLayoutEffect(() => join?.(ticket), [join]);
  const safeToRemove = useCallback(() => done?.(ticket), [done]);
  return context ? [context.present, safeToRemove] : [true, null];
}

function edges(style: CSSStyleDeclaration, a: string, b: string) {
  return [`padding-${a}`, `padding-${b}`, `border-${a}-width`, `border-${b}-width`].reduce(
    (sum, name) => sum + parseFloat(style.getPropertyValue(name)),
    0,
  );
}

interface Spot {
  node: HTMLElement;
  left: number;
  top: number;
  width: number;
  height: number;
  x: number;
  y: number;
}

function spotOf(node: HTMLElement): Spot | null {
  const style = getComputedStyle(node);
  if (style.position === "absolute" || style.position === "fixed") return null;
  const outer = style.boxSizing === "border-box";
  const width = parseFloat(style.width) + (outer ? 0 : edges(style, "left", "right"));
  const height = parseFloat(style.height) + (outer ? 0 : edges(style, "top", "bottom"));
  const { x, y } = node.getBoundingClientRect();
  return {
    node,
    left: node.offsetLeft,
    top: node.offsetTop,
    width: Number.isFinite(width) ? width : node.offsetWidth,
    height: Number.isFinite(height) ? height : node.offsetHeight,
    x,
    y,
  };
}

let popped = 0;

function pop({ node, left, top, width, height, x, y }: Spot) {
  const root = node.getRootNode() as Document | ShadowRoot;
  const id = String(++popped);
  const sheet = new CSSStyleSheet();
  const write = (atLeft: number, atTop: number) =>
    sheet.replaceSync(
      `[data-pop="${id}"]{position:absolute!important;left:${atLeft}px!important;top:${atTop}px!important;` +
        `width:${width}px!important;height:${height}px!important;margin:0!important;` +
        `box-sizing:border-box!important;grid-area:auto!important}`,
    );
  node.setAttribute("data-pop", id);
  write(left, top);
  root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
  const now = node.getBoundingClientRect();
  write(left + x - now.x, top + y - now.y);
  return () => {
    node.removeAttribute("data-pop");
    root.adoptedStyleSheets = root.adoptedStyleSheets.filter((each) => each !== sheet);
  };
}

interface PopProps {
  present: boolean;
  pop: boolean;
  nodes: Set<HTMLElement>;
  children?: ReactNode;
}

class Pop extends Component<PopProps> {
  restores: (() => void)[] = [];

  getSnapshotBeforeUpdate(previous: PopProps) {
    if (!this.props.pop || !previous.present || this.props.present) return null;
    const nodes = [...this.props.nodes];
    return nodes
      .filter((node) => !nodes.some((other) => other !== node && other.contains(node)))
      .map(spotOf)
      .filter((spot) => spot !== null);
  }

  componentDidUpdate(_: PopProps, __: unknown, spots: Spot[] | null) {
    if (this.props.present) this.restore();
    else if (spots) this.restores = spots.map(pop);
  }

  componentWillUnmount() {
    this.restore();
  }

  restore() {
    for (const restore of this.restores) restore();
    this.restores = [];
  }

  render() {
    return this.props.children;
  }
}

interface ItemProps {
  data: unknown;
  present: boolean;
  skip: boolean;
  pop: boolean;
  propagate: boolean;
  onGone(): void;
  children?: ReactNode;
}

function Item({ data, present, skip, pop, propagate, onGone, children }: ItemProps) {
  const outer = useContext(Context);
  const parent = propagate ? outer : null;
  const here = present && (parent?.present ?? true);
  const [ticket] = useState(() => ({}));
  const [store] = useState(() => ({
    joined: new Set<object>(),
    finished: new Set<object>(),
    nodes: new Set<HTMLElement>(),
    present,
    here,
    settled: false,
    onGone,
    parent,
    check() {
      if (this.here || ![...this.joined].every((each) => this.finished.has(each))) return;
      if (!this.present) this.onGone();
      if (this.parent && !this.parent.present) this.parent.done(ticket);
    },
  }));

  useInsertionEffect(() => {
    Object.assign(store, { present, here, onGone, parent });
  });

  const actions = useMemo(
    () => ({
      skip: () => skip && !store.settled,
      join(each: object) {
        store.joined.add(each);
        return () => {
          store.joined.delete(each);
          store.finished.delete(each);
          queueMicrotask(() => store.check());
        };
      },
      done(each: object) {
        if (store.here) return;
        store.finished.add(each);
        store.check();
      },
      place(node: HTMLElement) {
        store.nodes.add(node);
        return () => {
          store.nodes.delete(node);
        };
      },
    }),
    [store],
  );
  const value = useMemo(() => ({ present: here, data, ...actions }), [here, data, actions]);

  const join = parent?.join;
  useLayoutEffect(() => join?.(ticket), [join]);

  useLayoutEffect(() => {
    store.settled = true;
  }, []);

  useLayoutEffect(() => {
    if (here) store.finished.clear();
    else store.check();
  }, [here]);

  return createElement(
    Context.Provider,
    { value },
    createElement(Pop, { present, pop, nodes: store.nodes }, children),
  );
}

interface Entry {
  key: string;
  element: ReactElement;
  leaving: boolean;
}

export function Presence({
  children,
  mode = "sync",
  initial = true,
  onExitComplete,
  data,
  propagate = true,
}: {
  children?: ReactNode;
  mode?: "sync" | "wait" | "popLayout";
  initial?: boolean;
  onExitComplete?: () => void;
  /** Reaches every child, also those leaving, for a function `exit`. */
  data?: unknown;
  /** `false` leaves these children alone when an outer `Presence` removes its parent. */
  propagate?: boolean;
}) {
  const shown = useRef<Entry[]>([]);
  const mounted = useRef(false);
  const alive = useRef(false);
  const removing = useRef(false);
  const [, redraw] = useReducer((count: number) => count + 1, 0);

  const incoming = Children.toArray(children)
    .filter(isValidElement)
    .map((element) => ({ key: String(element.key), element, leaving: false }));
  const wanted = new Set(incoming.map((entry) => entry.key));
  const left = shown.current
    .map((entry, index) => ({ entry: { ...entry, leaving: true }, index }))
    .filter(({ entry }) => !wanted.has(entry.key));
  const known = new Set(shown.current.map((entry) => entry.key));
  const entries: Entry[] =
    mode === "wait" && left.length > 0 ? incoming.filter((entry) => known.has(entry.key)) : [...incoming];
  for (const { entry, index } of left) entries.splice(index, 0, entry);

  useInsertionEffect(() => {
    shown.current = entries;
  });

  useLayoutEffect(() => {
    mounted.current = true;
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const remove = (key: string) => {
    if (!alive.current && mounted.current) return;
    const next = shown.current.filter((entry) => !(entry.key === key && entry.leaving));
    if (next.length === shown.current.length) return;
    shown.current = next;
    removing.current = true;
    redraw();
    if (!next.some((entry) => entry.leaving)) onExitComplete?.();
  };

  const skip = !initial && !mounted.current;

  return createElement(
    Measure,
    {
      before: () => {
        if (!removing.current) return;
        removing.current = false;
        take();
      },
    },
    entries.map((entry) =>
      createElement(
        Item,
        {
          key: entry.key,
          data,
          present: !entry.leaving,
          skip,
          pop: mode === "popLayout",
          propagate,
          onGone: () => remove(entry.key),
        },
        entry.element,
      ),
    ),
  );
}

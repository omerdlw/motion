import type { Controls, Outcome } from "./controls.ts";
import { copyOf } from "./copy.ts";

export interface Motion {
  x: number;
  y: number;
  strength: number;
  turn: number;
}

interface Part {
  frame(motion: Motion): void;
  remove(): void;
}

export interface Effect {
  name: string;
  amount: number;
  run(element: Element, controls: Controls): void;
}

const TOP_SPEED = 1400;
const EASING = 0.45;
const REST = 0.02;
const IDLE = 30;
const SVG = "http://www.w3.org/2000/svg";

interface Runner {
  attach(controls: Controls): void;
}

const runners = new Map<string, WeakMap<Element, Runner>>();

function turnOf(style: CSSStyleDeclaration) {
  const own = style.rotate.endsWith("deg") && !style.rotate.includes(" ") ? parseFloat(style.rotate) : 0;
  if (!style.transform || style.transform === "none") return (own * Math.PI) / 180;
  const { a, b } = new DOMMatrix(style.transform);
  return (own * Math.PI) / 180 + Math.atan2(b, a);
}

function runner(element: Element, make: () => Part, done: () => void): Runner {
  let part: Part | null = null;
  let current: Controls;
  let over = false;
  let frame = 0;
  let idle = 0;
  let last: { x: number; y: number; time: number } | null = null;
  const speed = { x: 0, y: 0 };

  function end() {
    cancelAnimationFrame(frame);
    frame = 0;
    part?.remove();
    part = null;
    last = null;
    speed.x = speed.y = 0;
  }

  function tick(time: number) {
    frame = 0;
    if (!element.isConnected) return void (end(), done());
    const rect = element.getBoundingClientRect();
    const here = { x: rect.x + rect.width / 2 + scrollX, y: rect.y + rect.height / 2 + scrollY, time };
    const before = last;
    last = here;
    if (before && time > before.time) {
      const seconds = (time - before.time) / 1000;
      speed.x += ((here.x - before.x) / seconds - speed.x) * EASING;
      speed.y += ((here.y - before.y) / seconds - speed.y) * EASING;
      const fast = Math.hypot(speed.x, speed.y);
      const strength = Math.min(1, fast / TOP_SPEED);
      idle = strength < REST ? idle + 1 : 0;
      part ??= make();
      part.frame({ x: speed.x, y: speed.y, strength, turn: turnOf(getComputedStyle(element)) });
      if (strength < REST && (over || idle > IDLE)) return end();
    }
    frame = requestAnimationFrame(tick);
  }

  const wake = () => {
    idle = 0;
    if (!frame) frame = requestAnimationFrame(tick);
  };

  return {
    attach(controls) {
      current = controls;
      over = false;
      part?.remove();
      part = null;
      const { play, reverse } = controls;
      controls.play = () => (play(), wake());
      controls.reverse = () => (reverse(), wake());
      void controls.finished.then((outcome: Outcome) => {
        if (current !== controls) return;
        over = true;
        if (outcome === "cancelled") end();
      });
      wake();
    },
  };
}

function effect(name: string, amount: number, make: (element: Element) => Part): Effect {
  if (!Number.isFinite(amount) || amount < 0)
    throw new TypeError(`motion: ${name} must be a positive number`);
  return {
    name,
    amount,
    run(element, controls) {
      let own = runners.get(name);
      if (!own) runners.set(name, (own = new WeakMap()));
      let found = own.get(element);
      if (!found) own.set(element, (found = runner(element, () => make(element), () => own.delete(element))));
      found.attach(controls);
    },
  };
}

function layer(element: Element, property: "transform" | "filter", value: string, composite: CompositeOperation = "add") {
  const animation = element.animate([{ [property]: value }, { [property]: value }], {
    duration: 1,
    fill: "forwards",
    composite,
  });
  animation.finish();
  return animation;
}

export function stretch(amount = 0.2): Effect {
  return effect("stretch", amount, (element) => {
    const animation = layer(element, "transform", "scale(1)");
    return {
      frame({ x, y, strength, turn }) {
        const angle = Math.atan2(y, x) - turn;
        const long = 1 + amount * strength;
        const value = `rotate(${angle}rad) scale(${long}, ${1 / Math.sqrt(long)}) rotate(${-angle}rad)`;
        (animation.effect as KeyframeEffect).setKeyframes([{ transform: value }, { transform: value }]);
      },
      remove: () => animation.cancel(),
    };
  });
}

let filters = 0;

export function directionalBlur(amount = 12): Effect {
  return effect("directionalBlur", amount, (element) => {
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("aria-hidden", "true");
    svg.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
    const filter = svg.appendChild(document.createElementNS(SVG, "filter"));
    const id = `motion-blur-${++filters}`;
    for (const [name, value] of [
      ["id", id],
      ["x", "-100%"],
      ["y", "-100%"],
      ["width", "300%"],
      ["height", "300%"],
      ["color-interpolation-filters", "sRGB"],
    ])
      filter.setAttribute(name!, value!);
    const blur = filter.appendChild(document.createElementNS(SVG, "feGaussianBlur"));
    blur.setAttribute("stdDeviation", "0 0");
    const root = element.getRootNode();
    (root instanceof ShadowRoot ? root : document.body).append(svg);
    const animation = layer(element, "filter", "none", "replace");
    const write = () => {
      const keys = animation.effect as KeyframeEffect;
      keys.setKeyframes([]);
      const own = getComputedStyle(element).filter;
      const value = `${own === "none" ? "" : `${own} `}url(#${id})`;
      keys.setKeyframes([{ filter: value }, { filter: value }]);
    };
    return {
      frame({ x, y, strength, turn }) {
        const angle = Math.atan2(y, x) - turn;
        const radius = amount * strength;
        const along = (value: number) => Math.round(radius * Math.abs(value) * 100) / 100;
        blur.setAttribute("stdDeviation", `${along(Math.cos(angle))} ${along(Math.sin(angle))}`);
        write();
      },
      remove() {
        animation.cancel();
        svg.remove();
      },
    };
  });
}

const COPIED = [
  "background",
  "border",
  "border-radius",
  "box-shadow",
  "color",
  "font",
  "padding",
  "text-align",
  "transform-origin",
  "display",
  "align-items",
  "justify-content",
  "gap",
];
const GAP = 1;

function echo(element: Element) {
  const node = copyOf(element);
  const style = getComputedStyle(element);
  for (const each of [node, ...node.querySelectorAll("[id]")]) each.removeAttribute("id");
  node.removeAttribute("data-layout");
  node.removeAttribute("data-carry");
  node.setAttribute("data-trail", "");
  node.setAttribute("aria-hidden", "true");
  node.inert = true;
  for (const name of COPIED) node.style.setProperty(name, style.getPropertyValue(name));
  Object.assign(node.style, {
    position: "fixed",
    margin: "0",
    boxSizing: "border-box",
    pointerEvents: "none",
    transition: "none",
    translate: "none",
    zIndex: "2147483645",
    opacity: "0",
    filter: "blur(3px)",
  });
  document.documentElement.append(node);
  return node;
}

export function trail(count = 6): Effect {
  return effect("trail", Math.round(count), (element) => {
    const length = Math.round(count);
    const nodes = Array.from({ length }, () => echo(element));
    const past: Record<string, string>[] = [];
    return {
      frame({ strength }) {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        const { offsetWidth: width = rect.width, offsetHeight: height = rect.height } = element as HTMLElement;
        const matrix = style.transform === "none" ? new DOMMatrix() : new DOMMatrix(style.transform);
        past.unshift({
          left: `${rect.x + rect.width / 2 - width / 2}px`,
          top: `${rect.y + rect.height / 2 - height / 2}px`,
          width: `${width}px`,
          height: `${height}px`,
          rotate: style.rotate,
          scale: style.scale,
          transform: `matrix(${matrix.a}, ${matrix.b}, ${matrix.c}, ${matrix.d}, 0, 0)`,
        });
        past.length = Math.min(past.length, length * GAP + 1);
        const visible = Math.min(1, strength * 3) * Number(style.opacity);
        nodes.forEach((node, i) => {
          const pose = past[Math.min(past.length - 1, (i + 1) * GAP)]!;
          Object.assign(node.style, pose, { opacity: String(visible * 0.22 * (1 - i / (length + 1))) });
        });
      },
      remove: () => nodes.forEach((node) => node.remove()),
    };
  });
}

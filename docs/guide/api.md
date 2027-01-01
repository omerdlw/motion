# API reference

Every export of the package, by entry point, with its signature and the guide that explains it.

## @omerdlw/motion

| Export | Signature | Guide |
|---|---|---|
| `animate` | `(target, keyframes, options?) => Controls` or `(from, to, options?) => Controls` | [Animate](animate.md) |
| `enter` | `(target, from, options?) => Controls` | [Enter and exit](enter-exit.md) |
| `exit` | `(target, to, options?) => Promise<void>`; `options.remove` | [Enter and exit](enter-exit.md) |
| `hover`, `press` | `(target, state, options?) => () => void`; `options.rest` times the way back | [Hover and press](hover-press.md) |
| `recipe` | `(definition, { select }?) => { attach(root, { enter }?) => Bound }` | [Recipes](recipes.md) |
| `createMotion` | `(defaults?) => { animate, enter, exit, hover, press, recipe }`, with shared timing | [Timing](timing.md) |
| `spring` | `({ duration, bounce? })` or `({ stiffness, damping })` | [Timing](timing.md) |
| `tween` | `({ duration?, ease? })` | [Timing](timing.md) |
| `bezier` | `(x1, y1, x2, y2) => (t) => number` | [Animate](animate.md) |
| `generator` | `(timing, from, to, velocity?) => Generator` | [Below](#generators) |
| `toLinear` | `(generator, samples?) => string`, a CSS `linear()` easing | [Below](#generators) |
| `toCssVars` | `(set) => Record<string, string>`, CSS custom properties | [Timing](timing.md) |
| `frame` | `(phase, task) => () => void` | [Animate](animate.md) |
| `configure` | `({ reduced?, instant? }) => void` | [Animate](animate.md) |

## @omerdlw/motion/layout

| Export | Signature | Guide |
|---|---|---|
| `layout` | `(root, change, options?) => Controls` | [Layout animations](layout.md) |
| `snapshot` | `(elements, keep?) => (optionsOf) => Controls`, the two halves of `layout` apart | [Below](#layout-in-two-steps) |

## @omerdlw/motion/react

| Export | Signature | Guide |
|---|---|---|
| `m` | One component per HTML and SVG tag, such as `m.div` | [React](react.md) |
| `m.create` | `(component) => component`, animated | [React](react.md) |
| `Presence` | Props `mode`, `initial`, `onExitComplete`, `data`, `propagate` | [React](react.md) |
| `LayoutGroup` | Prop `timing` | [React](react.md) |
| `useValue` | `(initial) => MotionValue` | [Values](values.md) |
| `useDerived` | `(read) => MotionValue` | [Values](values.md) |
| `useFollow` | `(source, spring) => MotionValue<number>` | [Values](values.md) |
| `useScroll` | `(options?) => MotionValue<number>` | [React](react.md) |
| `useReducedMotion` | `() => boolean` | [React](react.md) |
| `useIsPresent` | `() => boolean` | [React](react.md) |
| `usePresence` | `() => [present, remove]`; `remove` is `null` while present | [React](react.md) |

## @omerdlw/motion/values

| Export | Signature | Guide |
|---|---|---|
| `value` | `(initial) => MotionValue` | [Values](values.md) |
| `derive` | `(read) => MotionValue` with `refresh()`, which reads again | [Values](values.md) |
| `follow` | `(source, spring) => MotionValue<number>` | [Values](values.md) |

## @omerdlw/motion/drag

| Export | Signature | Guide |
|---|---|---|
| `drag` | `(element, options) => { start(event), stop() }` | [Drag](drag.md) |

## @omerdlw/motion/scroll

| Export | Signature | Guide |
|---|---|---|
| `scroll` | `(callback or controls, options?) => () => void` | [Scroll](scroll.md) |
| `inView` | `(target, entered, options?) => () => void` | [Scroll](scroll.md) |
| `scrollTo` | `(top, options?) => { finished, stop() }` | [Scroll](scroll.md) |

## @omerdlw/motion/page

| Export | Signature | Guide |
|---|---|---|
| `transition` | `(change, options?) => { finished, skip(), cancel() }` | [Page transitions](page-transitions.md) |

## @omerdlw/motion/effects

| Export | Signature | Guide |
|---|---|---|
| `directionalBlur` | `(amount?) => Effect` | [Motion effects](motion-effects.md) |
| `stretch` | `(amount?) => Effect` | [Motion effects](motion-effects.md) |
| `trail` | `(count?) => Effect` | [Motion effects](motion-effects.md) |

## Generators

A generator is the curve behind an animation, for drawing it or driving something of your own.

```ts
import { generator, spring, toLinear } from "@omerdlw/motion";

const curve = generator(spring({ duration: 0.6, bounce: 0.2 }), 0, 1);
curve.duration;
curve.at(0.1);
element.style.transitionTimingFunction = toLinear(curve);
```

`at(time)` takes seconds and returns `{ value, velocity, done }`.

## Layout in two steps

`snapshot` measures the elements at once and returns a function to call after the change. Use it when the change does not happen inside one callback.

```ts
import { snapshot } from "@omerdlw/motion/layout";

const play = snapshot(() => list.children);
reorder();
play(() => ({ duration: 0.4 }));
```

## Types

| Entry point | Types |
|---|---|
| `@omerdlw/motion` | `AnimateOptions`, `BehaviorOptions`, `Bound`, `Controls`, `Ease`, `Effect`, `Generator`, `Keyframes`, `Look`, `MotionBlur`, `MotionConfig`, `Moves`, `Outcome`, `Recipe`, `Sample`, `SpringOptions`, `State`, `Target`, `TimingOptions`, `TweenOptions`, `Value` |
| `@omerdlw/motion/react` | `MotionProps`, `MotionStyle`, `ElementSource` |
| `@omerdlw/motion/values` | `MotionValue`, `CoastOptions` |
| `@omerdlw/motion/drag` | `Drag`, `DragInfo`, `DragOptions`, `Edges` |
| `@omerdlw/motion/scroll` | `Edge`, `InViewOptions`, `ScrollOptions`, `ScrollToOptions`, `Trip` |
| `@omerdlw/motion/page` | `Transition`, `TransitionOptions` |
| `@omerdlw/motion/effects` | `Effect`, `Motion` |

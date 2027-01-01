# React

The React layer provides animated elements, exit animations and layout animations for React 19 and later.

```tsx
import { LayoutGroup, m, Presence, useIsPresent, usePresence } from "@omerdlw/motion/react";

<Presence mode="popLayout" initial={false}>
  {open && <m.div key="card" enter={{ opacity: 0 }} exit={{ opacity: 0 }} press={{ scale: 0.97 }} layout />}
</Presence>;
```

## Element props

Every HTML and SVG tag is available as `m.*`. It accepts its usual props and `ref`, and the following.

| Prop | Values | Default |
|---|---|---|
| `enter` | State to start from; `false` mounts without animating | |
| `animate` | State the element holds; a change animates to it | |
| `exit` | State to leave with, or a function of the `Presence` `data`; requires `Presence` | |
| `animateKey` | A change applies `animate` again, so `onRest` is called even for the same look | |
| `onRest` | Called with `"animate"` or `"exit"` when that animation finishes | |
| `hover`, `press` | State while active | |
| `inView` | State while the element is in view | |
| `inViewOptions` | `once`, `amount`, `margin`, `root` | [Below](#inview) |
| `timing` | Timing for states without their own | |
| `motion` | A recipe definition; props of the same name take precedence | |
| `layout` | `true`, or a shared name | `false` |
| `layoutMode` | `"position"` moves without scaling to the new size | |

`style` also accepts [values](values.md), and `x`, `y` for the `translate` property.

## inView

`inView` is a state the element holds while it is in view. `inViewOptions` takes the options of the [`inView` function](scroll.md#inview), and `root` can also be a ref.

```tsx
<m.li animate={{ opacity: 0, y: 24 }} inView={{ opacity: 1, y: 0 }} inViewOptions={{ once: true, amount: 0.5 }} />
```

- It applies over `animate`, and `hover` and `press` apply over it.
- When the element leaves the view it returns to its state without `inView`. With `once: true` it keeps the `inView` state and is no longer watched.
- An `exit` that is running wins over it.
- Reduced motion applies to it as to other states.
- `animate` is applied in the browser. To hide a server-rendered element before it is seen, put the hidden look in `style`.
- The element is watched where it is drawn, so a state that moves it out of view can make it leave and enter again.

## Your own components

`m.create(Component)` animates a component of yours or of a library, such as a router's link. It takes the component's props and the element props above.

```tsx
const MotionLink = m.create(Link);

<MotionLink href="/about" press={{ scale: 0.97 }} />;
```

- The component has to pass `ref` on to a DOM element, on its first render, and keep that element.
- It has to pass `style` on for [values](values.md), `x` and `y` in `style`, and `data-*` props for a shared `layout` name and `layoutMode`.
- A motion prop is not passed to the component, even when the component has a prop of the same name.
- The same component comes back for the same input. A component defined inside a render is a new input each time, so it remounts.

## Presence

| Prop | Values | Default |
|---|---|---|
| `children` | Elements with a `key` | |
| `mode` | `"sync"` `"wait"` `"popLayout"` | `"sync"` |
| `initial` | Plays `enter` on the first mount | `true` |
| `onExitComplete` | Called when the last leaving child is done | |
| `data` | Passed to every `exit` function, including those of leaving children |
| `propagate` | `false` leaves the children alone when an outer `Presence` removes their parent (default `true`) | |

## LayoutGroup

| Prop | Values | Default |
|---|---|---|
| `children` | Content with `layout` elements | |
| `timing` | Default layout timing of its children | |

## Hooks

| Hook | Returns |
|---|---|
| `useIsPresent()` | `false` while the component is leaving |
| `useReducedMotion()` | `true` when motion is reduced, following `configure` |
| `useValue(initial)` | A value that lives as long as the component |
| `useDerived(read)` | A value computed from other values |
| `useFollow(source, spring)` | A value that follows `source` on a spring |
| `useScroll(options)` | A value from 0 to 1 that follows the scroll position |
| `usePresence()` | `[present, safeToRemove]`; call the second when a custom exit is done |

## useScroll

`useScroll` is [`scroll`](scroll.md) as a value. It takes the same options, and `target` and `container` can also be refs.

```tsx
const ref = useRef<HTMLElement>(null);
const progress = useScroll({ target: ref });
const opacity = useDerived(() => progress.get());

<m.section ref={ref} style={{ opacity }} />;
```

- The value is 0 on the server and until the browser has measured.
- While a given ref or element is `null`, nothing is measured and the value keeps what it had.
- A ref is read after the component that calls `useScroll` renders. For an element that another component mounts on its own, keep the element in state and pass that.

## Behavior

- Server-rendered elements do not play `enter` on hydration.
- A removed child stays until its `exit` animations finish.
- Layout is measured when an element with `layout`, or a `LayoutGroup`, renders again.
- `popLayout` takes `m` elements and HTML elements that are direct children of `Presence` out of the flow. A plain element that your own component renders around `m` elements stays.

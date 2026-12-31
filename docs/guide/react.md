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
| `timing` | Timing for states without their own | |
| `motion` | A recipe definition; props of the same name take precedence | |
| `layout` | `true`, or a shared name | `false` |
| `layoutMode` | `"position"` moves without scaling to the new size | |

`style` also accepts [values](values.md), and `x`, `y` for the `translate` property.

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
| `usePresence()` | `[present, safeToRemove]`; call the second when a custom exit is done |

## Behavior

- Server-rendered elements do not play `enter` on hydration.
- A removed child stays until its `exit` animations finish.
- Layout is measured when an element with `layout`, or a `LayoutGroup`, renders again.
- `popLayout` removes only `m` elements from the flow. A plain `div` around them stays.

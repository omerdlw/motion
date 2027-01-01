# Animate

`animate` animates elements or numbers. The other functions of the library are built on it.

```ts
import { animate } from "@omerdlw/motion";

animate(element, { x: 120, opacity: 1 });
animate(items, { opacity: [0, 1] }, { delay: (i) => i * 0.04 });
animate(0, 100, { duration: 1, onUpdate: (value) => (label.textContent = value.toFixed(0)) });
```

## Arguments

| Argument | Values | Default |
|---|---|---|
| `target` | An element or a list of elements | |
| `keyframes` | An object of values, described below | |
| `from`, `to` | Two numbers, in place of a target and keyframes | |
| `options` | Timing and behavior, described below | `{}` |

## Values

Each value is either a destination or a `[from, to]` pair.

| Key | Values | Unit of a plain number |
|---|---|---|
| `x`, `y` | Offset, written to `translate` | `px` |
| `rotate` | Angle | `deg` |
| `scale` | Factor | none |
| `opacity` | From 0 to 1 | none |
| `blur` | Radius, zero or greater | `px` |
| Any CSS property | camelCase or kebab-case | `px` for lengths |
| `--custom` | Custom property | none |

## Options

| Option | Values | Default |
|---|---|---|
| `duration` | Seconds | `0.6` |
| `ease` | Four Bézier numbers, or `(t) => number` | `[0.33, 0, 0.1, 1]` |
| `bounce` | Makes the timing a spring | |
| `stiffness`, `damping` | A physical spring | |
| `delay` | Seconds, or `(index, total) => seconds` | `0` |
| `onUpdate` | Receives the number; for elements, the progress from 0 to 1, averaged over them when they stagger | |
| `reduced` | `"respect"` `"ignore"` | `"respect"` |
| `motionBlur` | A number, an effect or a list of them | |

## Controls

`animate` returns a set of controls. `layout`, `enter` and `scroll` use the same shape.

| Member | Description |
|---|---|
| `play()` | Starts or resumes the animation |
| `pause()` | Holds the current frame |
| `reverse()` | Reverses the direction |
| `stop()` | Ends the animation and keeps the current state |
| `cancel()` | Ends the animation and restores the initial state |
| `time` | Position in seconds; writable |
| `speed` | Playback rate; writable |
| `duration` | Total seconds, including the delay |
| `finished` | Resolves once with `"finished"`, `"stopped"` or `"cancelled"` |

## Behavior

- A new animation of the same property stops the previous one and continues from its current value.
- Springs inherit the current velocity. Tweens inherit the position only.
- `finished` never rejects.
- When the user prefers reduced motion, position, size and blur change immediately. Opacity and color still animate.
- `translate` cannot be combined with `x` or `y`, and `filter` cannot be combined with `blur`.
- Invalid values throw a `TypeError` before any element changes.

## Timing per property

`properties` gives single properties their own timing. `x` and `y` share the `translate` property, so the `x` entry is used, or the `y` entry when there is no `x` entry.

```ts
animate(card, { opacity: 1, scale: 1 }, {
  duration: 0.6,
  bounce: 0.2,
  properties: { opacity: { duration: 0.12 } },
});
```

## Frames and global settings

`frame(phase, task)` runs `task(delta)` on every frame in the `"read"`, `"update"` or `"render"` phase and returns a function that cancels it. `delta` is in seconds.

`configure({ reduced, instant })` sets how every animation behaves. `reduced` is `"user"` (follow the system, the default), `"always"` or `"never"`. `instant` writes end states without animating, which is useful in tests. Animations are also instant where the Web Animations API is missing.

`bezier(x1, y1, x2, y2)` returns the easing function of a cubic bezier curve.

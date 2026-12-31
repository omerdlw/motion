# Timing

A timing is either a tween or a spring. It is a spring when it defines `bounce` or `stiffness`.

```ts
import { spring, tween } from "@omerdlw/motion";

spring({ duration: 0.65, bounce: 0.18 });
spring({ stiffness: 170, damping: 20 });
tween({ duration: 0.4, ease: [0.4, 0, 0.6, 1] });
```

## Spring options

| Option | Values | Default |
|---|---|---|
| `duration` | Perceived duration in seconds | |
| `bounce` | 0 has no overshoot; higher values bounce more | `0` |
| `stiffness` | Used with `damping` instead of the two options above | |
| `damping` | Must be greater than 0, otherwise the spring never settles | |

## Tween options

| Option | Values | Default |
|---|---|---|
| `duration` | Seconds | `0.6` |
| `ease` | Four Bézier numbers, or `(t) => number` | `[0.33, 0, 0.1, 1]` |

## Functions

| Function | Returns |
|---|---|
| `spring(options)` | A spring timing with `bounce` filled in |
| `tween(options)` | A typed tween timing |
| `createMotion(defaults)` | `animate`, `hover`, `press`, `enter`, `exit` and `recipe` with shared defaults |
| `generator(options, from, to, velocity)` | `duration` and `at(time)`, to sample a curve |
| `toCssVars(set)` | `--name-duration` and `--name-ease` for each entry |
| `toLinear(curve, samples)` | A CSS `linear()` string |

## Behavior

- `{ duration: 0.5 }` alone is a tween. Use `spring()` or add `bounce` to create a spring.
- An `ease`, `bounce` or `stiffness` passed to a single call replaces the defaults of `createMotion`.

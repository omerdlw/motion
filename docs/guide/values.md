# Values

A value is a number or string that changes over time without rendering.

```ts
import { derive, follow, value } from "@omerdlw/motion/values";

const x = value(0);
const stop = x.on((latest) => (el.style.translate = `${latest}px`));
x.animate(200, { duration: 0.5, bounce: 0.2 });
```

| Method | Does |
|---|---|
| `get()` | Current value |
| `set(next)` | Writes it; velocity is measured between consecutive calls |
| `jump(next)` | Stops any animation and writes it with no velocity |
| `velocity()` | Units per second |
| `animate(to, options)` | Animates a number, taking over the current velocity; returns controls |
| `coast({ velocity, power, timeConstant })` | Decays to `from + power * velocity`; defaults `0.8` and `0.35` seconds |
| `stop()` | Stops the animation where it is |
| `isAnimating()` | Whether an animation is running |
| `on(listener)` | Calls `listener` on every change; returns an unsubscribe function |

`derive(read)` is computed from the values `read` calls `get()` on. `follow(source, spring)` chases another value on a spring. Both subscribe to their sources only while they have listeners.

Value animations are instant under `configure({ instant: true })`. They do not follow the reduced motion preference on their own: check it where the movement is decided.

## React

```tsx
import { m, useDerived, useValue } from "@omerdlw/motion/react";

const x = useValue(0);
const opacity = useDerived(() => 1 - x.get() / 200);
return <m.div style={{ x, opacity }} />;
```

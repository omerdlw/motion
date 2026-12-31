# Hover and press

`hover` and `press` declare the state of an element while it is hovered or pressed. The return to rest is handled automatically.

```ts
import { hover, press } from "@omerdlw/motion";

const stopHover = hover(card, { scale: 1.04 });
const stopPress = press(card, { scale: 0.97 });
```

## Arguments

Both functions return a function that removes the behavior.

| Argument | Values | Default |
|---|---|---|
| `target` | An element or a list of elements | |
| `state` | The active state | |
| `options` | Any [timing](timing.md), and `delay` | Spring, `0.45` s, bounce `0.2` |
| `options.rest` | Timing of the return to rest | Same as `options` |

## Behavior

- `hover` ignores touch input.
- `press` also responds to Enter and Space on the focused element.
- `press` takes precedence over `hover` for the same property.
- A press ends on release anywhere, or when the window loses focus.

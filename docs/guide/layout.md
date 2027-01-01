# Layout animations

`layout` measures elements before and after a DOM change and animates the difference.

```ts
import { layout } from "@omerdlw/motion/layout";

layout(list, () => list.prepend(item));
```

## Arguments

`layout(root, change, options)` returns [controls](animate.md).

| Argument | Values | Default |
|---|---|---|
| `root` | The element whose contents change | |
| `change` | A synchronous function that edits the DOM | |
| `options` | Any [animate option](animate.md) | Spring, `0.65` s, bounce `0.12` |

## Behavior

- The root, its direct children and elements with `data-layout` are tracked.
- Only `transform` and corner radius are animated.
- Untracked content stretches briefly while its container changes size.
- Elements with `display: inline` are not tracked.
- `reverse` stops at the previous state. `cancel`, or the next `layout` call, releases it.
- Velocity carries over with springs only.
- When motion is reduced or instant, nothing moves and `onUpdate` receives `1` once.

## Position only

With `data-layout-mode="position"` (in React, `layoutMode="position"`) an element moves to its new place at its new size instead of scaling from the old one.

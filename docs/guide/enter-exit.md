# Enter and exit

`enter` animates an element from a given state to its own style. `exit` animates it to a given state and removes it.

```ts
import { enter, exit } from "@omerdlw/motion";

enter(card, { opacity: 0, y: 16, blur: 8 });
await exit(card, { opacity: 0, blur: 8 });
```

## enter

`enter(target, from, options)` returns [controls](animate.md).

| Argument | Values | Default |
|---|---|---|
| `target` | An element or a list of elements | |
| `from` | The initial state | |
| `options` | Any [animate option](animate.md) | Tween, `0.6` s |

## exit

`exit(target, to, options)` returns a promise.

| Argument | Values | Default |
|---|---|---|
| `target` | An element or a list of elements | |
| `to` | The final state | |
| `options` | Any [animate option](animate.md) | Tween, `0.6` s |
| `options.remove` | Removes the element when the animation ends | `true` |

## Behavior

- Calling `enter` on an element that is leaving reverses it, and the element is not removed.
- Inline styles written by the library are cleared once the element is at rest.
- A `delay` function staggers a list of elements.

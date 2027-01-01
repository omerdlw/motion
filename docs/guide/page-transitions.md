# Page transitions

`transition` animates the current view out, runs your change and animates the new view in. Matching elements move between the two views.

```ts
import { transition } from "@omerdlw/motion/page";

transition(() => router.show(next), {
  exit: { opacity: 0 },
  enter: { opacity: 0, y: 12, blur: 8 },
});
```

## Options

`transition(change, options)` accepts:

| Option | Values | Default |
|---|---|---|
| `root` | `() => element` that transitions | `main`, otherwise `body` |
| `exit` | Final state of the old view | `{ opacity: 0 }` |
| `enter` | Initial state of the new view | `{ opacity: 0 }` |
| `timing` | Timing of both views | `0.5` s |
| `carryTiming` | Timing of carried elements | Spring, `0.8` s, bounce `0.12` |
| `carry` | A name or a list of names to carry | Every name |

## Return value

| Member | Description |
|---|---|
| `finished` | Resolves with `"finished"` or `"cancelled"` |
| `skip()` | Jumps to the new view |
| `cancel()` | Stops the transition and aborts the change |

## Attributes

| Attribute | Description |
|---|---|
| `data-carry="name"` | The element moves to the element with the same name in the next view |

## Behavior

- `change` receives an `AbortSignal`. A slow change should check it before writing to the page.
- Every `data-carry` element inside `root` is carried unless `carry` narrows the selection.
- A new transition takes over from the running one, including elements in flight.
- If `change` throws, the old view is restored and `finished` rejects.
- With reduced motion, only `change` runs.
- A carried `<canvas>` shows the drawing it had when it was copied. A WebGL canvas created without `preserveDrawingBuffer` may be copied blank.

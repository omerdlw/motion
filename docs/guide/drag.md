# Drag

`drag` moves values with a pointer. The values decide what follows.

```ts
import { drag } from "@omerdlw/motion/drag";
import { value } from "@omerdlw/motion/values";

const y = value(0);
y.on((latest) => (sheet.style.translate = `0px ${latest}px`));

const gesture = drag(sheet, {
  y,
  constraints: { top: 0, bottom: 0 },
  elastic: { top: 0.05, bottom: 0.5 },
  onEnd: ({ offset, velocity }) => {
    if (offset.y > 80 || velocity.y > 400) close();
  },
});
```

| Option | Values | Default |
|---|---|---|
| `x`, `y` | Values to move; an axis without one does not follow | |
| `constraints` | `top` `bottom` `left` `right`, as values | |
| `elastic` | Share of the movement followed past a constraint | `0.35` |
| `threshold` | Pixels before it counts as a drag | `3` |
| `listen` | Starts on `pointerdown` on the element | `true` |
| `onStart`, `onMove`, `onEnd`, `onCancel` | `onMove` and `onEnd` receive `{ offset, velocity }` in pixels and pixels per second | |

The result has `start(event)`, to begin from another element's `pointerdown`, and `stop()`, to remove the listeners. `Escape`, `pointercancel` and window blur return the values to where they were and call `onCancel` instead of `onEnd`. For touch, set `touch-action` on the element or the handle so the browser does not scroll instead.

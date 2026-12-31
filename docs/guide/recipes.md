# Recipes

A recipe describes the motion of a component once and can be attached to any number of elements.

```ts
import { recipe } from "@omerdlw/motion";

const poster = recipe({
  enter: { opacity: 0, y: 16 },
  exit: { opacity: 0, scale: 0.94 },
  press: { scale: 0.97 },
  parts: { image: { hover: { scale: 1.06 } } },
});

const bound = poster.attach(element);
await bound.exit();
```

## Definition

| Key | Values | Default |
|---|---|---|
| `enter`, `exit` | States, each with an optional `timing` | |
| `hover`, `press` | States, each with an optional `timing` | |
| `rest` | Timing of the return from hover and press | The `timing` of the state |
| `parts` | The same keys for named child elements | |

## Options

`recipe(definition, options)` accepts:

| Option | Values | Default |
|---|---|---|
| `select` | `(name) => selector` for a part | `[data-part="name"]` |

`attach(root, options)` accepts:

| Option | Values | Default |
|---|---|---|
| `enter` | Plays the enter state immediately | `true` |

## Bound methods

| Method | Description |
|---|---|
| `enter()` | Brings back elements that are leaving |
| `exit({ remove })` | Plays the exit states; removes the root unless `remove` is `false` |
| `update(definition)` | Replaces the definition |
| `detach()` | Removes hover and press behavior |

## Behavior

- Parts follow the hover and press states of the root.
- Parts that share a name can be staggered with a `delay` function.
- Every state is validated on creation, so mistakes surface early.

# Scroll

Link animations to the scroll position, react to elements entering the view and scroll smoothly.

```ts
import { inView, scroll, scrollTo } from "@omerdlw/motion/scroll";

scroll((progress) => (bar.style.scale = `${progress} 1`));
inView(cards, (card) => void animate(card, { opacity: [0, 1] }), { once: true });
scrollTo(0);
```

## scroll

`scroll(linked, options)` accepts controls to scrub or a `(progress) => void` function. It returns a function that stops it.

| Option | Values | Default |
|---|---|---|
| `target` | Element whose passage is measured | The whole scroll range |
| `container` | The scrolling element | The page |
| `axis` | `"x"` `"y"` | `"y"` |
| `offset` | Two `"elementEdge viewEdge"` strings built from `start`, `center`, `end` or numbers | `["start end", "end start"]` |

In React, [`useScroll`](react.md#usescroll) gives the same progress as a value.

## inView

`inView(target, entered, options)` returns a function that stops observing. `entered` may return a function to run when the element leaves.

| Option | Values | Default |
|---|---|---|
| `root` | The scrolling element | The viewport |
| `margin` | CSS margin around the root | |
| `amount` | `"some"`, `"all"` or a number from 0 to 1 | `"some"` |
| `once` | Fires only the first time | `false` |

In React, `m` elements take an [`inView` prop](react.md#inview).

## scrollTo

`scrollTo(top, options)` returns `finished` and `stop()`.

| Option | Values | Default |
|---|---|---|
| `container` | The scrolling element | The page |
| Any [timing](timing.md) | How it moves | Tween, `0.7` to `1.8` s depending on distance |
| `reduced` | `"respect"` `"ignore"` | `"respect"` |

## Behavior

- `scrollTo` stops as soon as the user scrolls, taps or presses a key.
- With `once`, leaving is not watched. The leave function is called when you stop observing.
- An element too large for the view to show the asked `amount`, such as one taller than the view with `"all"`, counts once it fills the view.

# Blur

`blur` is a value like any other. It is layered on top of the existing `filter` of the element.

```ts
animate(element, { opacity: [0, 1], blur: [8, 0] });
exit(card, { opacity: 0, blur: 8 });
animate(element, { x: 300 }, { motionBlur: 8 });
```

## Properties

| Name | Used in | Values | Default |
|---|---|---|---|
| `blur` | Any state | Pixels, zero or greater | `0` |
| `motionBlur` | Options of `animate` and `layout` | Pixels, or [motion effects](motion-effects.md) | Off |

## Behavior

- `blur` is supported by `animate`, `enter`, `exit`, `hover`, `press`, recipes, `m` elements, `Presence` and page transitions.
- At zero, no `filter` is left on the element.
- A numeric `motionBlur` follows the speed of the movement and is sharp at both ends.
- In `layout`, `motionBlur` applies to everything that moves. To blur only what appears or leaves, use `blur` in `enter` and `exit`.
- A `filter` changed by CSS while `blur` is animating or held takes effect after the next animation.
- Blurring large areas is expensive. A radius of 6 to 10 px is usually sufficient.
- Nothing is blurred unless requested, and nothing is blurred when the user prefers reduced motion.

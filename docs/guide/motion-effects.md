# Motion effects

Motion effects are passed to `motionBlur` and respond to the measured speed of the element.

```ts
import { directionalBlur, stretch, trail } from "@omerdlw/motion/effects";

animate(element, { x: 300 }, { motionBlur: directionalBlur(12) });
animate(element, { x: 300 }, { motionBlur: [directionalBlur(12), stretch(0.12)] });
```

## Effects

| Effect | Argument | Default |
|---|---|---|
| `directionalBlur(radius)` | Blur along the direction of travel, in pixels | `12` |
| `stretch(amount)` | Stretch along the direction of travel | `0.2` |
| `trail(count)` | Number of faint copies behind the element | `6` |

## Behavior

- Effects reach full strength at about 1400 pixels per second, so short movements remain subtle.
- Effects run JavaScript on every frame. Avoid applying them to many elements at once.
- `directionalBlur` uses an SVG filter and splits diagonal movement over both axes. It has not been tested in Safari.
- Trail copies are placed at the document root, so styles from ancestor selectors may not apply to them. They can slightly dim the element.
- A trail copy of a `<canvas>` keeps the drawing it had when the movement began.
- Effects do not run when the user prefers reduced motion.

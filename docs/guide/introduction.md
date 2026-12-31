# Introduction

`@omerdlw/motion` is an animation library for the web with no dependencies. It runs on the Web Animations API, works without a framework and provides an optional React layer.

## Scope

| Area | Provided by |
|---|---|
| Tweens and springs | [`animate`](animate.md), [timing functions](timing.md) |
| Appearance and interaction | [`enter`, `exit`](enter-exit.md), [`hover`, `press`](hover-press.md), [`recipe`](recipes.md) |
| Blur | [`blur` and `motionBlur`](blur.md), [motion effects](motion-effects.md) |
| Layout changes | [`layout`](layout.md), [shared elements](shared-elements.md) |
| Navigation | [`transition`](page-transitions.md) |
| Scrolling | [`scroll`, `inView`, `scrollTo`](scroll.md) |
| React | [`m`, `Presence`, `LayoutGroup`](react.md) |

## Design principles

- Animations can be interrupted at any point. The new animation starts from the current state.
- The reduced motion preference of the user is respected by default.
- Invalid input throws before any element changes.
- Features ship as separate entry points, so unused code is not bundled.

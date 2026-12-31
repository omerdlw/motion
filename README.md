# @omerdlw/motion

Animation library for the web with no dependencies. It works without a framework and has an optional React layer.

[![npm](https://img.shields.io/npm/v/@omerdlw/motion.svg)](https://www.npmjs.com/package/@omerdlw/motion)
[![CI](https://github.com/omerdlw/motion/actions/workflows/ci.yml/badge.svg)](https://github.com/omerdlw/motion/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[Documentation and playground](https://omerdlw.github.io/motion/) · [Changelog](CHANGELOG.md) · [npm](https://www.npmjs.com/package/@omerdlw/motion)

## Features

- Tweens and springs on the Web Animations API, interruptible with velocity carried over
- Enter, exit, hover and press behavior, and reusable recipes
- Layout (FLIP) animations with shared elements
- Page transitions that carry elements between views
- Blur that preserves the element's own `filter`, with motion blur, stretch and trail effects
- Motion values and pointer dragging
- Scroll-linked animation and in-view triggers
- Respects the reduced motion preference

## Installation

```bash
npm install @omerdlw/motion
```

React 19 or newer is an optional peer dependency, needed only for `@omerdlw/motion/react`.

The library requires the Web Animations API, including composite operations, and the CSS `linear()` easing function. The automated tests run in Chromium, Firefox and WebKit.

## Usage

```ts
import { animate, spring } from "@omerdlw/motion";

animate(card, { x: 120, opacity: 1 }, spring({ duration: 0.65, bounce: 0.18 }));
animate(items, { opacity: [0, 1], blur: [8, 0] }, { delay: (i) => i * 0.04 });
```

```tsx
import { m, Presence } from "@omerdlw/motion/react";

<Presence mode="popLayout">
  {items.map((item) => (
    <m.li key={item.id} layout enter={{ opacity: 0, blur: 8 }} exit={{ opacity: 0, blur: 8 }}>
      {item.name}
    </m.li>
  ))}
</Presence>;
```

### Entry points

| Import | Contents |
|---|---|
| `@omerdlw/motion` | Core and behaviors, under 10 kB gzipped |
| `@omerdlw/motion/layout` | Layout animations |
| `@omerdlw/motion/react` | React layer |
| `@omerdlw/motion/values` | Values that change over time |
| `@omerdlw/motion/drag` | Pointer dragging |
| `@omerdlw/motion/page` | Page transitions |
| `@omerdlw/motion/scroll` | Scroll utilities |
| `@omerdlw/motion/effects` | Motion effects |

## Documentation

| Guide | Covers |
|---|---|
| [Introduction](docs/guide/introduction.md) | Scope and design principles |
| [Installation](docs/guide/installation.md) | Package, entry points, browser support |
| [Animate](docs/guide/animate.md) | Arguments, values, options, controls |
| [Timing](docs/guide/timing.md) | Springs, tweens, shared defaults |
| [Enter and exit](docs/guide/enter-exit.md) | `enter`, `exit` |
| [Hover and press](docs/guide/hover-press.md) | `hover`, `press` |
| [Recipes](docs/guide/recipes.md) | `recipe` and parts |
| [Blur](docs/guide/blur.md) | `blur`, `motionBlur` |
| [Motion effects](docs/guide/motion-effects.md) | Directional blur, stretch, trail |
| [Layout animations](docs/guide/layout.md) | `layout` |
| [Shared elements](docs/guide/shared-elements.md) | `data-layout` |
| [Page transitions](docs/guide/page-transitions.md) | `transition`, `data-carry` |
| [Scroll](docs/guide/scroll.md) | `scroll`, `inView`, `scrollTo` |
| [React](docs/guide/react.md) | `m`, `Presence`, `LayoutGroup`, hooks |
| [Values](docs/guide/values.md) | `value`, `derive`, `follow` |
| [Drag](docs/guide/drag.md) | `drag` |
| [API reference](docs/guide/api.md) | Every export and its signature |

## Development

```bash
npm install
npx playwright install
npm run verify
```

[CONTRIBUTING.md](CONTRIBUTING.md) covers the workflow and releases.

## Ecosystem

These projects are developed together and share their tools and release process.

| Project | Role |
| --- | --- |
| [`@omerdlw/core`](https://github.com/omerdlw/core) | Microkernel and declarative UI modules for React apps |
| [`@omerdlw/ui-sdk`](https://github.com/omerdlw/ui-sdk) | React components with an open look and motion |
| [`@omerdlw/glass`](https://github.com/omerdlw/glass) | Liquid glass refraction for the DOM |
| [`@omerdlw/motion`](https://github.com/omerdlw/motion) | Animation library for the web |
| [Guffin](https://github.com/omerdlw/guffin) | Film and series diary, built on the packages |
| [EQuakes](https://github.com/omerdlw/equakes) | Live earthquake map and archive, built on the packages |

## License

[MIT](LICENSE) © Ömer Deliavcı

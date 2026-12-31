# Installation

Install the package from npm and import from the entry point that provides the feature you need.

## Install the package

```bash
npm install @omerdlw/motion
```

React 19 or later is an optional peer dependency. It is required only for `@omerdlw/motion/react`.

## Entry points

| Import | Contents |
|---|---|
| `@omerdlw/motion` | `animate`, timing functions, `enter`, `exit`, `hover`, `press`, `recipe` |
| `@omerdlw/motion/layout` | `layout` |
| `@omerdlw/motion/values` | `value`, `derive`, `follow` |
| `@omerdlw/motion/drag` | `drag` |
| `@omerdlw/motion/page` | `transition` |
| `@omerdlw/motion/scroll` | `scroll`, `inView`, `scrollTo` |
| `@omerdlw/motion/effects` | `directionalBlur`, `stretch`, `trail` |
| `@omerdlw/motion/react` | `m`, `Presence`, `LayoutGroup`, `useValue`, `useDerived`, `useFollow`, `useReducedMotion`, `useIsPresent`, `usePresence` |

The [API reference](api.md) lists every export.

## Browser support

The library requires the Web Animations API, including composite operations, and the CSS `linear()` easing function. The latter is available from Chrome 113, Firefox 112 and Safari 17.2.

The automated tests run in Chromium, Firefox and WebKit.

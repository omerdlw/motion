# Changelog

What is new in each version of Motion.

## 1.0.1 - 1 January 2027

### New

- Your own React components can be animated, such as a router's link, with `m.create`.
- React elements can animate while they are in view with `inView`, and follow the scroll position with `useScroll`.

### Fixed

- Dragging no longer stops as soon as it starts when another element was in focus.
- Elements enter and leave in the right order, and one that leaves gives up its space at once.
- Progress is reported correctly when elements start one after another or motion is reduced, and a finished animation can be played again after a newer one is canceled.
- Drawings stay visible during page transitions, and elements taller than the screen are noticed when they come into view.

## 1.0.0 - 31 December 2026

The first public release.

- Smooth animations with natural spring movement, which can be interrupted at any moment
- Ready behavior for elements that appear, leave, or are hovered and pressed
- Elements and pages that glide to their new place instead of jumping
- Dragging, and movement that follows the scroll position
- Motion blur and other effects
- An optional React layer

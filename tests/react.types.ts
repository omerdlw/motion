import { createElement as h, type Ref } from "react";
import { m } from "../src/react.ts";

// Checked by the type check: a created component keeps its own props and takes the motion props.
const Link = (props: { href: string; ref?: Ref<HTMLAnchorElement>; style?: { color?: string } }) => h("a", props);
const Animated = m.create(Link);

export const linked = h(Animated, { href: "/", enter: { opacity: 0 }, style: { x: 4 } });

// @ts-expect-error `href` is still required.
export const missing = h(Animated, { enter: { opacity: 0 } });

// @ts-expect-error A tag name is not a component.
m.create("div");

export const seen = h(m.div, {
  inView: { opacity: 1 },
  inViewOptions: { once: true, amount: 0.5, margin: "-10px", root: { current: null as Element | null } },
});

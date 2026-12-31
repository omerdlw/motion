import { createElement as h } from "react";
import { m } from "../src/react.ts";
import { value } from "../src/store.ts";

// Checked by the type check: a style takes values and the x and y shorthands.
export const typed = h(m.div, { style: { opacity: value(1), width: value<number | string>("auto"), x: 3, y: value(0) } });

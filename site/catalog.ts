import changelog from "../CHANGELOG.md?raw";
import animate from "../docs/guide/animate.md?raw";
import api from "../docs/guide/api.md?raw";
import blur from "../docs/guide/blur.md?raw";
import drag from "../docs/guide/drag.md?raw";
import enterExit from "../docs/guide/enter-exit.md?raw";
import hoverPress from "../docs/guide/hover-press.md?raw";
import installation from "../docs/guide/installation.md?raw";
import introduction from "../docs/guide/introduction.md?raw";
import layout from "../docs/guide/layout.md?raw";
import motionEffects from "../docs/guide/motion-effects.md?raw";
import pageTransitions from "../docs/guide/page-transitions.md?raw";
import react from "../docs/guide/react.md?raw";
import recipes from "../docs/guide/recipes.md?raw";
import scroll from "../docs/guide/scroll.md?raw";
import sharedElements from "../docs/guide/shared-elements.md?raw";
import timing from "../docs/guide/timing.md?raw";
import values from "../docs/guide/values.md?raw";
import { type Demo, demos } from "./demos.ts";
import { type Block, type Doc, parse } from "./markdown.ts";

export interface Page {
  slug: string;
  group: string;
  doc: Doc;
  demo?: Demo;
}

type Entry = [slug: string, source: string, demo?: string];

const GROUPS: [string, Entry[]][] = [
  ["Getting started", [["introduction", introduction], ["installation", installation], ["changelog", changelog]]],
  [
    "Animation",
    [["animate", animate, "stagger"], ["timing", timing, "spring"], ["enter-exit", enterExit, "enter-exit"], ["hover-press", hoverPress, "gestures"], ["recipes", recipes]],
  ],
  ["Gestures and values", [["values", values], ["drag", drag]]],
  ["Effects", [["blur", blur, "blur"], ["motion-effects", motionEffects, "motion-blur"]]],
  [
    "Layout and navigation",
    [["layout", layout, "layout"], ["shared-elements", sharedElements, "shared"], ["page-transitions", pageTransitions, "page"], ["scroll", scroll, "scroll"]],
  ],
  ["Integrations", [["react", react]]],
  ["Reference", [["api", api]]],
];

export const SECTIONS = GROUPS.map(([title, entries]) => ({
  title,
  pages: entries.map(([slug, source, demo]): Page => ({ slug, group: title, doc: parse(source), demo: demos.find((each) => each.id === demo) })),
}));

export const PAGES = SECTIONS.flatMap((section) => section.pages);

const textOf = (block: Block) => (block.kind === "heading" ? block.text : block.kind === "html" ? block.html : block.code);

export function search(query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const holds = (text: string) => words.every((word) => text.toLowerCase().includes(word));
  const rank = ({ group, doc }: Page) => {
    if (holds(doc.title)) return 0;
    if (doc.blocks.some((block) => block.kind === "heading" && holds(block.text))) return 1;
    if (holds(`${group} ${doc.summary}`)) return 2;
    return holds(`${doc.title} ${group} ${doc.summary} ${doc.blocks.map(textOf).join(" ")}`) ? 3 : 4;
  };
  return PAGES.map((page) => [page, rank(page)] as const)
    .filter(([, score]) => score < 4)
    .sort((a, b) => a[1] - b[1])
    .map(([page]) => page);
}

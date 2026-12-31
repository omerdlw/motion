import { animate, enter, exit, generator, hover, press, spring } from "../src/index.ts";
import { directionalBlur, stretch, trail } from "../src/effects.ts";
import { layout } from "../src/layout.ts";
import { transition } from "../src/page.ts";
import { inView, scroll } from "../src/scroll.ts";
import { type Control, el, type Values } from "./dom.ts";

export interface Running {
  play?(): void;
  stop?(): void;
  actions?: { label: string; run(): void }[];
}

export interface Demo {
  id: string;
  controls: Control[];
  mount(stage: HTMLElement, values: Values, preview: boolean): Running;
  code(values: Values): Record<string, string>;
}

const num = (values: Values, key: string) => Number(values[key]);
const range = (key: string, label: string, value: number, min: number, max: number, step: number, unit = ""): Control => ({
  type: "range", key, label, value, min, max, step, unit,
});
const choice = (key: string, options: string[], label: string): Control => ({ type: "choice", key, options, label, value: options[0]! });
const sprung = (values: Values) => spring({ duration: num(values, "duration"), bounce: num(values, "bounce") });
const springCode = (values: Values) => `spring({ duration: ${values.duration}, bounce: ${values.bounce} })`;
const timingControls = (duration = 0.7, bounce = 0.15) => [
  range("duration", "Duration", duration, 0.2, 2, 0.05, "s"),
  range("bounce", "Bounce", bounce, 0, 0.6, 0.05),
];
const moving = (values: Values) => ({ ...sprung(values), motionBlur: num(values, "blur") });
const movingCode = (values: Values) =>
  `{ duration: ${values.duration}, bounce: ${values.bounce}${Number(values.blur) ? `, motionBlur: ${values.blur}` : ""} }`;
const motionBlur = (value = 8) => range("blur", "Motion blur", value, 0, 24, 1, "px");
const shade = (i: number) => `hsl(0 0% ${88 - (i % 6) * 11}%)`;

function loop(play: () => void, every = 2200) {
  const first = setTimeout(play, 300);
  const timer = setInterval(play, every);
  return () => {
    clearTimeout(first);
    clearInterval(timer);
  };
}

const card = () => el("div", { class: "card" }, "Aurora", el("small", { textContent: "A soft arrival" }));

const presence: Demo = {
  id: "enter-exit",
  controls: [range("y", "Offset", 24, 0, 80, 2, "px"), range("scale", "Scale", 0.9, 0.5, 1, 0.01), range("blur", "Blur", 10, 0, 24, 1, "px"), ...timingControls()],
  mount(stage, values, preview) {
    const node = stage.appendChild(card());
    if (preview) node.style.scale = "0.6";
    let shown = true;
    const hidden = () => ({ opacity: 0, y: num(values, "y"), blur: num(values, "blur"), ...(preview ? {} : { scale: num(values, "scale") }) });
    const play = () => {
      shown = !shown;
      if (shown) enter(node, hidden(), sprung(values));
      else void exit(node, hidden(), { ...sprung(values), remove: false });
    };
    enter(node, hidden(), sprung(values));
    if (!preview) return { play };
    let back: ReturnType<typeof setTimeout>;
    const blink = () => {
      play();
      back = setTimeout(play, 500);
    };
    const stop = loop(blink, 2400);
    return {
      stop() {
        stop();
        clearTimeout(back);
      },
    };
  },
  code: (v) => ({
    Vanilla: `import { enter, exit, spring } from "@omerdlw/motion";

const hidden = { opacity: 0, y: ${v.y}, scale: ${v.scale}, blur: ${v.blur} };
const timing = ${springCode(v)};

enter(card, hidden, timing);
await exit(card, hidden, timing);`,
    React: `import { m, Presence } from "@omerdlw/motion/react";

const hidden = { opacity: 0, y: ${v.y}, scale: ${v.scale}, blur: ${v.blur} };

<Presence>
  {open && (
    <m.div key="card" enter={hidden} exit={hidden}
      timing={{ duration: ${v.duration}, bounce: ${v.bounce} }} />
  )}
</Presence>`,
  }),
};

const FILTERS: Record<string, string> = { None: "none", Invert: "invert(1)", Dim: "brightness(0.5)", Shadow: "drop-shadow(0 18px 24px rgb(128 128 128 / 0.6))" };

const blur: Demo = {
  id: "blur",
  controls: [choice("filter", Object.keys(FILTERS), "Existing filter"), range("blur", "Blur", 16, 0, 32, 1, "px"), range("duration", "Duration", 1.1, 0.2, 2.5, 0.05, "s")],
  mount(stage, values, preview) {
    const node = stage.appendChild(card());
    if (preview) node.style.scale = "0.6";
    node.style.filter = FILTERS[String(values.filter)]!;
    let soft = false;
    const play = () => {
      soft = !soft;
      animate(node, { blur: soft ? num(values, "blur") : 0 }, { duration: num(values, "duration") });
    };
    if (!preview) animate(node, { blur: [num(values, "blur"), 0] }, { duration: num(values, "duration") });
    return { play, stop: preview ? loop(play, 1500) : undefined };
  },
  code: (v) => ({
    Vanilla: `import { animate } from "@omerdlw/motion";

card.style.filter = "${FILTERS[String(v.filter)]}";
animate(card, { blur: [${v.blur}, 0] }, { duration: ${v.duration} });`,
  }),
};

const stagger: Demo = {
  id: "stagger",
  controls: [choice("from", ["Start", "Center", "End"], "Origin"), range("step", "Step", 0.04, 0, 0.12, 0.005, "s"), range("blur", "Blur", 8, 0, 20, 1, "px"), ...timingControls(0.7, 0.2)],
  mount(stage, values, preview) {
    const grid = stage.appendChild(el("div", { class: "dots" }));
    const dots = Array.from({ length: preview ? 18 : 30 }, () => grid.appendChild(el("i")));
    if (preview) grid.style.scale = "0.62";
    const delay = (i: number) => {
      const from = String(values.from);
      const origin = from === "Start" ? 0 : from === "End" ? dots.length - 1 : (dots.length - 1) / 2;
      return Math.abs(i - origin) * num(values, "step");
    };
    const play = () => void animate(dots, { opacity: [0, 1], y: [18, 0], scale: [0.4, 1], blur: [num(values, "blur"), 0] }, { ...sprung(values), delay });
    play();
    return { play, stop: preview ? loop(play, 2400) : undefined };
  },
  code: (v) => ({
    Vanilla: `import { animate, spring } from "@omerdlw/motion";

animate(dots, { opacity: [0, 1], y: [18, 0], blur: [${v.blur}, 0] }, {
  ...${springCode(v)},
  delay: (i) => i * ${v.step},
});`,
  }),
};

const timing: Demo = {
  id: "spring",
  controls: [...timingControls(0.8, 0.3), range("velocity", "Initial velocity", 0, -6, 6, 0.5), motionBlur()],
  mount(stage, values, preview) {
    const curve = generator(sprung(values), 0, 1, num(values, "velocity"));
    const length = Math.max(curve.duration, 0.1);
    const path = Array.from({ length: 121 }, (_, i) => `${i ? "L" : "M"}${(i / 120) * 100} ${80 - curve.at((length * i) / 120).value * 55}`).join("");
    stage.insertAdjacentHTML("beforeend", `<svg class="graph" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="100" y1="25" y2="25"/><line x1="0" x2="100" y1="80" y2="80"/><path d="${path}"/></svg>`);
    const svg = stage.querySelector<SVGElement>(".graph")!;
    let node: HTMLElement | null = null;
    let lane: HTMLElement | null = null;
    if (preview) svg.style.inset = "20px", (svg.style.width = "calc(100% - 40px)"), (svg.style.height = "calc(100% - 40px)");
    else {
      lane = stage.appendChild(el("div", { class: "runway" }));
      node = lane.appendChild(el("div", { class: "orb" }));
    }
    let there = false;
    const play = () => {
      void animate(svg, { opacity: [0, 1], blur: [6, 0] }, { duration: 0.6 });
      if (!node || !lane) return;
      there = !there;
      animate(node, { x: there ? (lane.clientWidth - node.offsetWidth) * 0.85 : 0 }, moving(values));
    };
    if (!preview) play();
    return { play, stop: preview ? loop(play, 2600) : undefined };
  },
  code: (v) => ({
    Vanilla: `import { animate, spring } from "@omerdlw/motion";

animate(element, { x: 320 }, ${movingCode(v)});`,
  }),
};

const effects: Demo = {
  id: "motion-blur",
  controls: [choice("effect", ["Directional", "Soft", "Stretch", "Trail", "Combined", "Off"], "Effect"), range("power", "Strength", 1, 0.25, 2, 0.05, "×"), range("spin", "Rotation", 0, 0, 360, 45, "°"), ...timingControls(0.8, 0.12)],
  mount(stage, values, preview) {
    const node = stage.appendChild(el("div", { class: "card" }, "Aurora", el("small", { textContent: "in motion" })));
    Object.assign(node.style, { width: preview ? "64px" : "132px", height: preview ? "64px" : "164px" });
    if (preview) node.textContent = "";
    let there = false;
    node.style.translate = `${preview ? -60 : -130}px 0px`;
    const kind = () => {
      const power = num(values, "power");
      return {
        Directional: [directionalBlur(16 * power)],
        Soft: [8 * power],
        Stretch: [stretch(0.25 * power)],
        Trail: [trail(Math.round(6 * power))],
        Combined: [directionalBlur(12 * power), stretch(0.12 * power)],
        Off: [],
      }[String(values.effect)]!;
    };
    const play = () => {
      there = !there;
      const reach = Math.min(preview ? 60 : 130, (stage.clientWidth - node.offsetWidth) / 2 - 12);
      animate(node, { x: there ? reach : -reach, rotate: there ? num(values, "spin") : 0 }, { ...sprung(values), motionBlur: kind() });
    };
    const first = preview ? undefined : setTimeout(play, 250);
    return { play, stop: preview ? loop(play, 1300) : () => clearTimeout(first) };
  },
  code: (v) => {
    const power = Number(v.power);
    const round = (value: number) => Math.round(value * 100) / 100;
    const [names, value] = {
      Directional: ["directionalBlur", `directionalBlur(${round(16 * power)})`],
      Soft: ["", `${round(8 * power)}`],
      Stretch: ["stretch", `stretch(${round(0.25 * power)})`],
      Trail: ["trail", `trail(${Math.round(6 * power)})`],
      Combined: ["directionalBlur, stretch", `[directionalBlur(${round(12 * power)}), stretch(${round(0.12 * power)})]`],
      Off: ["", "0"],
    }[String(v.effect)]!;
    return {
      Vanilla: `import { animate, spring } from "@omerdlw/motion";
${names ? `import { ${names} } from "@omerdlw/motion/effects";\n` : ""}
animate(card, { x: 260, rotate: ${v.spin} }, {
  ...${springCode(v)},
  motionBlur: ${value},
});`,
      React: `${names ? `import { ${names} } from "@omerdlw/motion/effects";\n\n` : ""}<m.div layout timing={{ motionBlur: ${value} }} />`,
    };
  },
};

const list: Demo = {
  id: "layout",
  controls: [...timingControls(0.65, 0.15), range("blur", "Blur", 10, 0, 24, 1, "px")],
  mount(stage, values, preview) {
    const rows = stage.appendChild(el("ul", { class: "rows" }));
    let made = 0;
    const row = () => {
      const i = made++;
      const swatch = el("b");
      swatch.style.background = shade(i % 6);
      const button = el("button", { type: "button" }, swatch, preview ? "" : `Track ${i + 1}`);
      const item = el("li", {}, button);
      button.onclick = async () => {
        await exit(item, { opacity: 0, x: 48, blur: num(values, "blur") }, { duration: 0.35, remove: false });
        layout(rows, () => item.remove(), moving(values));
      };
      return item;
    };
    for (let i = 0; i < (preview ? 3 : 4); i++) rows.append(row());
    const shuffle = () => layout(rows, () => rows.append(rows.firstElementChild!), moving(values));
    const add = () => {
      if (rows.children.length > 5) rows.lastElementChild!.remove();
      const item = row();
      layout(rows, () => rows.prepend(item), moving(values));
      enter(item, { opacity: 0, x: -24, blur: num(values, "blur") }, sprung(values));
    };
    if (preview) {
      rows.style.cssText = "width:70%;margin:0;align-self:center;pointer-events:none";
      return { stop: loop(shuffle, 1500) };
    }
    return { play: add, actions: [{ label: "Add", run: add }, { label: "Shuffle", run: shuffle }] };
  },
  code: (v) => ({
    Vanilla: `import { enter, spring } from "@omerdlw/motion";
import { layout } from "@omerdlw/motion/layout";

layout(list, () => list.prepend(item), ${movingCode(v)});
enter(item, { opacity: 0, x: -24, blur: ${v.blur} });`,
    React: `<Presence mode="popLayout">
  {items.map((item) => (
    <m.li key={item.id} layout
      enter={{ opacity: 0, x: -24, blur: ${v.blur} }}
      exit={{ opacity: 0, x: 48, blur: ${v.blur} }}
      timing={${movingCode(v)}}>
      {item.name}
    </m.li>
  ))}
</Presence>`,
  }),
};

const shared: Demo = {
  id: "shared",
  controls: [...timingControls(0.55, 0.25), motionBlur()],
  mount(stage, values, preview) {
    const bar = stage.appendChild(el("div", { class: "tabs-demo" }));
    const names = preview ? ["One", "Two", "Three"] : ["Diary", "Lists", "Reviews"];
    let at = 0;
    const pick = (i: number) => {
      at = i;
      tabs.forEach((tab, n) => tab.setAttribute("aria-pressed", String(n === i)));
      layout(bar, () => tabs[i]!.prepend(pill), moving(values));
    };
    const tabs = names.map((name, i) => bar.appendChild(el("button", { type: "button", onclick: () => pick(i) }, el("span", { textContent: name }))));
    const pill = el("i", { class: "pill" });
    pill.dataset.layout = preview ? "shared-preview" : "shared";
    tabs[0]!.prepend(pill);
    tabs[0]!.setAttribute("aria-pressed", "true");
    const play = () => pick((at + 1) % tabs.length);
    return { play, stop: preview ? loop(play, 1100) : undefined };
  },
  code: (v) => ({
    Vanilla: `import { layout } from "@omerdlw/motion/layout";

layout(tabs, () => next.prepend(pill), ${movingCode(v)});`,
    React: `<LayoutGroup timing={${movingCode(v)}}>
  {tabs.map((tab) => (
    <button key={tab} onClick={() => setActive(tab)}>
      {tab === active && <m.i layout="pill" />}
      {tab}
    </button>
  ))}
</LayoutGroup>`,
  }),
};

const gestures: Demo = {
  id: "gestures",
  controls: [range("hover", "Hover scale", 1.06, 1, 1.3, 0.01), range("press", "Press scale", 0.94, 0.7, 1, 0.01), range("lift", "Lift", 8, 0, 30, 1, "px"), ...timingControls(0.45, 0.25)],
  mount(stage, values, preview) {
    const node = stage.appendChild(card());
    node.tabIndex = 0;
    node.lastElementChild!.textContent = "Hover or press";
    if (preview) {
      node.style.scale = "0.6";
      let up = false;
      return { stop: loop(() => void animate(node, { scale: (up = !up) ? 0.66 : 0.6 }, sprung(values)), 1100) };
    }
    const stops = [
      hover(node, { scale: num(values, "hover"), y: -num(values, "lift") }, sprung(values)),
      press(node, { scale: num(values, "press") }, sprung(values)),
    ];
    return { stop: () => stops.forEach((stop) => stop()) };
  },
  code: (v) => ({
    Vanilla: `import { hover, press, spring } from "@omerdlw/motion";

hover(card, { scale: ${v.hover}, y: ${-Number(v.lift)} }, ${springCode(v)});
press(card, { scale: ${v.press} }, ${springCode(v)});`,
    React: `<m.button
  hover={{ scale: ${v.hover}, y: ${-Number(v.lift)} }}
  press={{ scale: ${v.press} }}
/>`,
  }),
};

const pages: Demo = {
  id: "page",
  controls: [range("blur", "Blur", 8, 0, 20, 1, "px"), range("duration", "Duration", 0.25, 0.15, 1, 0.05, "s")],
  mount(stage, values, preview) {
    const root = stage.appendChild(el("div", { class: "mini" }));
    let open: number | null = null;
    let trip: ReturnType<typeof transition> | undefined;
    const poster = (i: number) => {
      const node = el("button", { type: "button", class: "poster" });
      node.style.background = shade(i);
      node.dataset.carry = `${preview ? "p" : "m"}-${i}`;
      node.setAttribute("aria-label", `Poster ${i + 1}`);
      return node;
    };
    const render = () => {
      if (open === null) {
        const shelf = el("div", { class: "shelf" });
        for (let i = 0; i < (preview ? 3 : 6); i++) {
          const node = poster(i);
          node.onclick = () => go(i);
          shelf.append(node);
        }
        root.replaceChildren(shelf);
      } else {
        const big = poster(open);
        big.onclick = () => go(null);
        root.replaceChildren(el("div", { class: "detail" }, big, el("div", { class: "line" }), el("div", { class: "line" }), el("button", { type: "button", class: "chip", textContent: "Back", onclick: () => go(null) })));
      }
    };
    const go = (next: number | null) => {
      const which = next ?? open!;
      trip = transition(
        () => {
          open = next;
          render();
        },
        {
          root: () => root,
          carry: `${preview ? "p" : "m"}-${which}`,
          exit: { opacity: 0, blur: num(values, "blur") },
          enter: { opacity: 0, y: 16, blur: num(values, "blur") },
          timing: { duration: num(values, "duration"), ease: [0.22, 1, 0.36, 1] },
          carryTiming: { ...spring({ duration: 0.55, bounce: 0.1 }), motionBlur: num(values, "blur") },
        },
      );
    };
    render();
    if (preview) {
      root.style.cssText = "scale:0.62;pointer-events:none;padding:24px";
      return {};
    }
    return { play: () => go(open === null ? 1 : null), stop: () => trip?.cancel() };
  },
  code: (v) => ({
    Vanilla: `import { transition } from "@omerdlw/motion/page";

transition(() => router.show(next), {
  exit: { opacity: 0, blur: ${v.blur} },
  enter: { opacity: 0, y: 16, blur: ${v.blur} },
  timing: { duration: ${v.duration} },${Number(v.blur) ? `\n  carryTiming: { motionBlur: ${v.blur} },` : ""}
});`,
  }),
};

const scrolling: Demo = {
  id: "scroll",
  controls: [range("y", "Offset", 36, 0, 80, 2, "px"), range("blur", "Blur", 10, 0, 24, 1, "px"), range("duration", "Duration", 0.8, 0.2, 1.6, 0.05, "s")],
  mount(stage, values, preview) {
    const bar = stage.appendChild(el("div", { class: "progress" }));
    const feed = stage.appendChild(el("div", { class: "feed" }));
    const items = Array.from({ length: 12 }, () => feed.appendChild(el("div")));
    if (preview) feed.style.cssText = "pointer-events:none;padding:16px 40px;scrollbar-width:none";
    const stops = [
      scroll((p) => (bar.style.scale = `${p} 1`), { container: feed }),
      inView(items, (item) => void animate(item, { opacity: [0, 1], y: [num(values, "y"), 0], blur: [num(values, "blur"), 0] }, { duration: num(values, "duration") }), { root: feed, once: !preview }),
    ];
    let down = false;
    const play = () => feed.scrollTo({ top: (down = !down) ? feed.scrollHeight : 0, behavior: "smooth" });
    const idle = preview ? loop(play, 2600) : undefined;
    return {
      play,
      stop() {
        stops.forEach((stop) => stop());
        idle?.();
      },
    };
  },
  code: (v) => ({
    Vanilla: `import { animate } from "@omerdlw/motion";
import { inView, scroll } from "@omerdlw/motion/scroll";

scroll((progress) => (bar.style.scale = \`\${progress} 1\`), { container: feed });

inView(items, (item) => {
  animate(item, { opacity: [0, 1], y: [${v.y}, 0], blur: [${v.blur}, 0] }, { duration: ${v.duration} });
}, { root: feed, once: true });`,
  }),
};

export const demos: Demo[] = [presence, blur, stagger, timing, effects, gestures, list, shared, pages, scrolling];


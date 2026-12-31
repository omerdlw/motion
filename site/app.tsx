import { Button, Switch, UIProvider } from "@omerdlw/ui-sdk";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

import { version } from "../package.json";
import { animate, enter, spring } from "../src/index.ts";
import { layout } from "../src/layout.ts";
import { PAGES, SECTIONS } from "./catalog.ts";
import { PageView } from "./page.tsx";
import { Search } from "./search.tsx";
import { themes } from "./theme.ts";

const subscribe = (changed: () => void) => {
  window.addEventListener("hashchange", changed);
  return () => window.removeEventListener("hashchange", changed);
};

const snappy = spring({ duration: 0.45, bounce: 0.18 });

export function App() {
  const hash = useSyncExternalStore(subscribe, () => location.hash);
  const [, wanted = "", section] = hash.split("/");
  const slug = wanted || "introduction";
  const page = PAGES.find((each) => each.slug === slug);
  const [menu, setMenu] = useState(false);
  const [blur, setBlur] = useState(() => localStorage.getItem("motion-blur") !== "off");
  const view = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLElement>(null);
  const nav = useRef<HTMLElement>(null);
  const mark = useRef<HTMLSpanElement>(null);
  const pill = useRef<HTMLElement>(null);
  const first = useRef(true);

  useEffect(() => {
    animate(mark.current!.children as unknown as HTMLElement[], { scale: [0.2, 1], opacity: [0, 1] }, { ...spring({ duration: 0.7, bounce: 0.4 }), delay: (i) => i * 0.08 });
  }, []);

  useLayoutEffect(() => {
    const title = page?.doc.title ?? "Page not found";
    document.title = `${title} · @omerdlw/motion`;
    document.querySelector('meta[name="description"]')!.setAttribute("content", page?.doc.summary.replace(/`|\[|\]\([^)]*\)/g, "") ?? title);
    window.scrollTo(0, 0);
    setMenu(false);
    const link = nav.current!.querySelector<HTMLElement>("[aria-current]");
    pill.current ??= Object.assign(document.createElement("i"), { className: "pill" });
    if (!link) pill.current.remove();
    else if (pill.current.parentElement !== link) layout(nav.current!, () => link.prepend(pill.current!), snappy);
    if (first.current) {
      first.current = false;
      return;
    }
    main.current!.focus({ preventScroll: true });
    enter(view.current!, { opacity: 0, y: 10 }, { duration: 0.45, ease: [0.22, 1, 0.36, 1] });
  }, [slug]);

  useEffect(() => {
    if (section) document.getElementById(section)?.scrollIntoView();
  }, [hash]);

  return (
    <UIProvider themes={themes}>
      <a
        className="skip"
        href="#content"
        onClick={(event) => {
          event.preventDefault();
          main.current!.focus();
        }}
      >
        Skip to content
      </a>
      <div className="shell">
        <aside className={menu ? "side open" : "side"} id="side">
          <a className="brand" href="#/">
            <span aria-hidden className="mark" ref={mark}>
              <i />
              <i />
              <i />
            </span>
            motion<small>{version}</small>
          </a>
          <Search blur={blur} />
          <label className="switch">
            Blur
            <Switch
              aria-label="Blur in examples"
              size="sm"
              checked={blur}
              onChange={(next) => {
                setBlur(next);
                localStorage.setItem("motion-blur", next ? "on" : "off");
              }}
            />
          </label>
          <nav aria-label="Documentation" className="nav" ref={nav}>
            {SECTIONS.map((each) => (
              <div key={each.title}>
                <h2>{each.title}</h2>
                {each.pages.map(({ slug: to, doc }) => (
                  <a aria-current={to === slug ? "page" : undefined} href={`#/${to}`} key={to}>
                    <span>{doc.title}</span>
                  </a>
                ))}
              </div>
            ))}
          </nav>
        </aside>
        <div className="bar">
          <a className="brand" href="#/">
            motion
          </a>
          <Button aria-controls="side" aria-expanded={menu} intent="ghost" onClick={() => setMenu(!menu)} size="sm">
            Menu
          </Button>
        </div>
        <main id="content" ref={main} tabIndex={-1}>
          <div className="view" ref={view}>
            {page ? (
              <PageView blur={blur} page={page} />
            ) : (
              <>
                <h1>Page not found</h1>
                <p className="lead">
                  The address does not match any page. <a href="#/">Go to the introduction.</a>
                </p>
              </>
            )}
          </div>
        </main>
      </div>
    </UIProvider>
  );
}

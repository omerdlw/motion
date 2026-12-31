import { Button, Dialog, Input } from "@omerdlw/ui-sdk";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { enter, spring } from "../src/index.ts";
import { search } from "./catalog.ts";

const isWriting = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

const optionId = (at: number) => `search-option-${at}`;

export function Search({ blur }: { blur: boolean }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const found = search(query);

  const show = () => {
    setQuery("");
    setActive(0);
    setOpen(true);
  };

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      const slash = event.key === "/" && !isWriting(event.target);
      const chord = event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey);
      if (!slash && !chord) return;
      event.preventDefault();
      show();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    const page = found[active];
    if (step && found.length) {
      event.preventDefault();
      const next = (active + step + found.length) % found.length;
      setActive(next);
      document.getElementById(optionId(next))?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter" && page) {
      event.preventDefault();
      location.hash = `#/${page.slug}`;
      setOpen(false);
    }
  };

  return (
    <>
      <Button className="search" look={{ label: "w-full justify-between" }} onClick={show} width="full">
        Search<kbd>⌘K</kbd>
      </Button>
      {createPortal(
      <Dialog aria-label="Search" focus={input} onClose={() => setOpen(false)} open={open}>
        <div ref={(node) => void (node && enter(node, { opacity: 0, blur: blur ? 8 : 0 }, spring({ duration: 0.4, bounce: 0.15 })))}>
          <Input
            aria-activedescendant={found[active] && optionId(active)}
            aria-autocomplete="list"
            aria-controls="search-results"
            aria-expanded
            aria-label="Search the documentation"
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Search pages"
            ref={input}
            role="combobox"
            value={query}
            width="full"
          />
          <div aria-label="Results" className="results" id="search-results" role="listbox">
            {found.map(({ doc, group, slug }, at) => (
              <a aria-selected={at === active} href={`#/${slug}`} id={optionId(at)} key={slug} onClick={() => setOpen(false)} onPointerMove={() => setActive(at)} role="option" tabIndex={-1}>
                {doc.title}
                <small>{group}</small>
              </a>
            ))}
          </div>
          <p className="found" role="status">
            {found.length === 0 ? `No results for “${query}”.` : `${found.length} ${found.length === 1 ? "result" : "results"}`}
          </p>
        </div>
      </Dialog>,
        document.body,
      )}
    </>
  );
}

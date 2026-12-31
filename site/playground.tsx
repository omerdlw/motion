import { Button, Segmented, Slider } from "@omerdlw/ui-sdk";
import { useEffect, useMemo, useRef, useState } from "react";

import { Copy, Source } from "./code.tsx";
import type { Demo, Running } from "./demos.ts";
import type { Control, Values } from "./dom.ts";

const defaults = (demo: Demo): Values => Object.fromEntries(demo.controls.map((control) => [control.key, control.value]));

const effective = (demo: Demo, values: Values, blur: boolean): Values =>
  blur || demo.id === "blur" || !("blur" in values) ? values : { ...values, blur: 0 };

export function Preview({ demo, blur }: { demo: Demo; blur: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = host.current!;
    let running: Running | undefined;
    const clear = () => {
      running?.stop?.();
      running = undefined;
      node.replaceChildren();
    };
    const watcher = new IntersectionObserver(([entry]) => {
      if (!entry!.isIntersecting) clear();
      else if (!running) running = demo.mount(node, effective(demo, defaults(demo), blur), true);
    });
    watcher.observe(node);
    return () => {
      watcher.disconnect();
      clear();
    };
  }, [demo, blur]);
  return <div aria-hidden className="preview" inert ref={host} />;
}

function Setting({ control, value, change, commit }: { control: Control; value: number | string; change(next: number | string): void; commit(): void }) {
  if (control.type === "range")
    return (
      <div className="slider">
        <Slider aria-label={control.label} max={control.max} min={control.min} onChange={(next: number) => change(next)} onCommit={commit} step={control.step} value={Number(value)} width="full" />
        <span aria-hidden>{control.label}</span>
        <output aria-hidden>{`${value}${control.unit ?? ""}`}</output>
      </div>
    );
  const grid = control.options.length > 4;
  return (
    <>
      <div className="field-label">{control.label}</div>
      <Segmented
        aria-label={control.label}
        items={control.options.map((option) => ({ value: option, label: option }))}
        look={grid ? { root: "grid grid-cols-3" } : undefined}
        onChange={(next: string) => {
          change(next);
          commit();
        }}
        value={String(value)}
        width="full"
      />
    </>
  );
}

export function Playground({ demo, blur }: { demo: Demo; blur: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const [values, setValues] = useState(() => defaults(demo));
  const [applied, setApplied] = useState({ values });
  const [running, setRunning] = useState<Running>({});
  const [language, setLanguage] = useState("Vanilla");
  const latest = useRef(values);
  latest.current = values;

  useEffect(() => {
    const node = host.current!;
    const next = demo.mount(node, effective(demo, applied.values, blur), false);
    setRunning(next);
    return () => {
      next.stop?.();
      node.replaceChildren();
    };
  }, [demo, applied, blur]);

  const sources = useMemo(() => demo.code(effective(demo, values, blur)), [demo, values, blur]);
  const languages = Object.keys(sources);
  const code = sources[language] ?? sources.Vanilla!;
  const reset = () => {
    const next = defaults(demo);
    latest.current = next;
    setValues(next);
    setApplied({ values: next });
  };

  return (
    <section aria-label="Example">
      <div className="play">
        <div className="frame">
          <div className="stage" ref={host} />
          <div className="actions">
            {running.actions?.map((action) => (
              <Button key={action.label} onClick={() => action.run()} shape="pill" size="sm">
                {action.label}
              </Button>
            ))}
          </div>
          {running.play && (
            <div className="replay">
              <Button onClick={() => running.play?.()} shape="pill" size="sm">
                Play
              </Button>
            </div>
          )}
        </div>
        <div className="panel">
          {demo.controls
            .filter((control) => blur || demo.id === "blur" || control.key !== "blur")
            .map((control) => (
              <Setting
                change={(next) => {
                  latest.current = { ...latest.current, [control.key]: next };
                  setValues(latest.current);
                }}
                commit={() => setApplied({ values: latest.current })}
                control={control}
                key={control.key}
                value={values[control.key]!}
              />
            ))}
          <Button className="reset" intent="ghost" onClick={reset} size="sm">
            Reset
          </Button>
        </div>
      </div>
      <div className="code">
        <header>
          {languages.length > 1 ? (
            <Segmented aria-label="Language" items={languages.map((each) => ({ value: each, label: each }))} onChange={setLanguage} value={language} />
          ) : (
            <span className="only">{languages[0]}</span>
          )}
          <Copy text={code} />
        </header>
        <Source code={code} />
      </div>
    </section>
  );
}

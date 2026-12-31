import { Button } from "@omerdlw/ui-sdk";
import { useEffect, useState } from "react";

const TOKENS = /("[^"\n]*"|`[^`]*`)|\b(import|from|const|await|return|export|function|true|false)\b|(?<![\w-])(-?\d+(?:\.\d+)?)/g;
const LOOKS = ["s", "k", "n"];

function highlight(code: string) {
  const parts = [];
  let from = 0;
  for (const match of code.matchAll(TOKENS)) {
    parts.push(code.slice(from, match.index));
    from = match.index + match[0].length;
    parts.push(
      <span className={LOOKS[match.slice(1).findIndex((group) => group !== undefined)]} key={match.index}>
        {match[0]}
      </span>,
    );
  }
  parts.push(code.slice(from));
  return parts;
}

export function Copy({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1400);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <Button onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true))} size="xs">
      {copied ? "Copied" : "Copy"}
    </Button>
  );
}

export function Source({ code, lang }: { code: string; lang?: string }) {
  return (
    <pre aria-label="Code" role="region" tabIndex={0}>
      <code>{lang === "bash" ? code : highlight(code)}</code>
    </pre>
  );
}

export function Block({ code, lang }: { code: string; lang?: string }) {
  return (
    <div className="code">
      <header>
        <span className="only">{lang === "bash" ? "Terminal" : lang === "tsx" ? "React" : "Vanilla"}</span>
        <Copy text={code} />
      </header>
      <Source code={code} lang={lang} />
    </div>
  );
}

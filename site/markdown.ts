export type Block =
  | { kind: "heading"; level: number; text: string; id: string }
  | { kind: "code"; code: string; lang: string }
  | { kind: "html"; html: string };

export interface Doc {
  title: string;
  summary: string;
  blocks: Block[];
}

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const slugOf = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const linkOf = (href: string) => {
  const [, page] = /^([\w-]+)\.md$/.exec(href) ?? [];
  return page ? `#/${page}` : href;
};

export function inline(text: string) {
  const codes: string[] = [];
  return escape(text.replace(/`([^`]*)`/g, (_, code) => `\u0000${codes.push(code) - 1}\u0000`))
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) => `<a href="${linkOf(href)}">${label}</a>`)
    .replace(/\u0000(\d+)\u0000/g, (_, at) => `<code>${escape(codes[Number(at)]!)}</code>`);
}

function table(rows: string[]) {
  const cells = rows.filter((row) => !/^\|[\s|:-]+$/.test(row)).map((row) => row.replace(/^\||\|$/g, "").split("|"));
  const line = (row: string[], tag: string, attributes = "") => `<tr>${row.map((cell) => `<${tag}${attributes}>${inline(cell.trim())}</${tag}>`).join("")}</tr>`;
  return `<div class="doc-table" role="region" aria-label="Table" tabindex="0"><table><thead>${line(cells[0]!, "th", ' scope="col"')}</thead><tbody>${cells.slice(1).map((row) => line(row, "td")).join("")}</tbody></table></div>`;
}

export function parse(source: string): Doc {
  const lines = source.split("\n");
  const blocks: Block[] = [];
  const take = (test: (line: string) => boolean) => {
    const taken: string[] = [];
    while (lines.length && test(lines[0]!)) taken.push(lines.shift()!);
    return taken;
  };
  const prose = (line: string) => line.trim() !== "" && !/^(```|#|\||- )/.test(line);
  const title = lines.shift()!.replace(/^#\s*/, "");
  take((line) => !line.trim());
  const summary = take(prose).join(" ");
  while (lines.length) {
    const line = lines[0]!;
    if (line.startsWith("```")) {
      const lang = lines.shift()!.slice(3);
      blocks.push({ kind: "code", lang, code: take((each) => !each.startsWith("```")).join("\n") });
      lines.shift();
    } else if (line.startsWith("#")) {
      lines.shift();
      const level = line.match(/^#+/)![0].length;
      const text = line.slice(level).trim().replace(/^\[(.*)\](\s.*)?$/, "$1$2");
      blocks.push({ kind: "heading", level, text, id: slugOf(text) });
    } else if (line.startsWith("|")) {
      blocks.push({ kind: "html", html: table(take((each) => each.startsWith("|"))) });
    } else if (line.startsWith("- ")) {
      const items = take((each) => each.startsWith("- ")).map((each) => `<li>${inline(each.slice(2))}</li>`);
      blocks.push({ kind: "html", html: `<ul>${items.join("")}</ul>` });
    } else if (line.trim()) {
      blocks.push({ kind: "html", html: `<p>${inline(take(prose).join(" "))}</p>` });
    } else lines.shift();
  }
  return { title, summary, blocks };
}

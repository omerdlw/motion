import { PAGES, type Page, SECTIONS } from "./catalog.ts";
import { Block, Copy } from "./code.tsx";
import { type Block as Part, inline } from "./markdown.ts";
import { Playground, Preview } from "./playground.tsx";

const Words = ({ text }: { text: string }) => <span dangerouslySetInnerHTML={{ __html: inline(text) }} />;

function Prose({ blocks, slug }: { blocks: Part[]; slug: string }) {
  return (
    <div className="prose">
      {blocks.map((block, at) => {
        if (block.kind === "code") return <Block code={block.code} key={at} lang={block.lang} />;
        if (block.kind === "html") return <div dangerouslySetInnerHTML={{ __html: block.html }} key={at} />;
        const Tag = block.level === 2 ? "h2" : "h3";
        return (
          <Tag id={block.id} key={at}>
            <a href={`#/${slug}/${block.id}`}>
              <Words text={block.text} />
            </a>
          </Tag>
        );
      })}
    </div>
  );
}

function Pager({ page }: { page: Page }) {
  const at = PAGES.indexOf(page);
  const links = [
    ["Previous", "prev", PAGES[at - 1], "←"],
    ["Next", "next", PAGES[at + 1], "→"],
  ] as const;
  return (
    <nav aria-label="Pages" className="pager">
      {links.map(
        ([label, rel, other, arrow]) =>
          other && (
            <a className={label.toLowerCase()} href={`#/${other.slug}`} key={rel} rel={rel}>
              <i aria-hidden>{arrow}</i>
              <span>
                <small>{label}</small>
                {other.doc.title}
              </span>
            </a>
          ),
      )}
    </nav>
  );
}

function Overview({ blur }: { blur: boolean }) {
  const command = "npm install @omerdlw/motion";
  return (
    <>
      <div className="install">
        <span>
          $ npm install <b>@omerdlw/motion</b>
        </span>
        <Copy text={command} />
      </div>
      {SECTIONS.filter((section) => section.pages.some((page) => page.demo)).map((section) => (
        <section key={section.title}>
          <h2 className="group">{section.title}</h2>
          <div className="grid-tiles">
            {section.pages
              .filter((page) => page.demo)
              .map((page) => (
                <a className="tile" href={`#/${page.slug}`} key={page.slug}>
                  <Preview blur={blur} demo={page.demo!} />
                  <span className="name">{page.doc.title}</span>
                </a>
              ))}
          </div>
        </section>
      ))}
    </>
  );
}

export function PageView({ page, blur }: { page: Page; blur: boolean }) {
  const { doc, demo, slug } = page;
  const blocks = demo ? doc.blocks.filter((block, at) => at > 0 || block.kind !== "code") : doc.blocks;
  return (
    <article>
      <h1>{doc.title}</h1>
      <p className="lead">
        <Words text={doc.summary} />
      </p>
      {demo && <Playground blur={blur} demo={demo} key={slug} />}
      {slug === "introduction" && <Overview blur={blur} />}
      <Prose blocks={blocks} slug={slug} />
      <Pager page={page} />
    </article>
  );
}

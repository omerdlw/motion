import { build } from "esbuild";
import { gzipSync } from "node:zlib";

async function size(entries) {
  const out = await build({
    stdin: {
      contents: entries.map((entry) => `export * from "./src/${entry}";`).join("\n"),
      resolveDir: ".",
      loader: "ts",
    },
    bundle: true,
    minify: true,
    format: "esm",
    write: false,
    external: ["react"],
  });
  return gzipSync(out.outputFiles[0].contents).length;
}

const main = await size(["index.ts"]);
const extra = (await size(["index.ts", "layout.ts"])) - main;
const react = (await size(["index.ts", "layout.ts", "react.ts"])) - main - extra;
const scroll = (await size(["index.ts", "scroll.ts"])) - main;
const page = (await size(["index.ts", "page.ts"])) - main;
const values = (await size(["index.ts", "store.ts"])) - main;
const drag = (await size(["index.ts", "drag.ts"])) - main;
const effects = (await size(["index.ts", "effects.ts"])) - main;
console.log(`main ${main} bytes gzip, limit 10240; layout adds ${extra}, react adds ${react}, scroll adds ${scroll}, page adds ${page}, effects adds ${effects}, values adds ${values}, drag adds ${drag}, limit 3072 each, react 5120`);
if (main >= 10240 || react >= 5120 || [extra, scroll, page, effects, values, drag].some((each) => each >= 3072)) process.exit(1);

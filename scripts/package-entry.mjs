import { build } from "esbuild";
import { readFile, writeFile } from "node:fs/promises";
const out = process.argv[2];
if (!out) throw Error("Supply an output .html file");
const read = (file) => readFile(file, "utf8");
const [source, style, license] = await Promise.all(
  ["entry.html", "src/sink/entry.css", "LICENSE"].map(read),
);
const { outputFiles } = await build({
  entryPoints: ["src/sink/entry.ts"],
  bundle: true,
  format: "iife",
  target: "es2022",
  write: false,
  minify: true,
});
const script = '<script type="module" src="/src/sink/entry.ts"></script>';
const link = '<link rel="stylesheet" href="/src/sink/entry.css">';
if (
  !source.includes(script) ||
  !source.includes(link) ||
  outputFiles.length !== 1 ||
  /<\/script/i.test(outputFiles[0].text)
)
  throw Error("Check embedded sink viewer");
await writeFile(
  out,
  source
    .replace(script, () => "<script>" + outputFiles[0].text + "</script>")
    .replace(link, () => "<style>" + style + "</style>")
    .replace("</html>", () => "<!--\n" + license + "\n--></html>"),
);

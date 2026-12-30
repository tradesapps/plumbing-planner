import { build } from "esbuild";
import { readFile, writeFile } from "node:fs/promises";
const output = process.argv[2];
if (!output) throw Error("Expected output HTML path");
const { outputFiles } = await build({
  entryPoints: ["src/triple/transfer-page.ts"],
  bundle: true,
  format: "iife",
  minify: true,
  target: "es2022",
  write: false,
  outfile: "transfer.js",
  loader: { ".ndjson": "text" },
});
const load = (path) => readFile(path, "utf8");
const js = outputFiles.find((f) => f.path.endsWith(".js")).text;
const css = outputFiles.find((f) => f.path.endsWith(".css")).text;
const script =
  '<script type="module" src="/src/triple/transfer-page.ts"></script>';
const html = await load("transfer.html");
if (!html.includes(script) || /<\/script/i.test(js))
  throw Error("Check standalone contents");
const notices = await Promise.all(
  ["LICENSE", "node_modules/three/LICENSE"].map(load),
);
await writeFile(
  output,
  html
    .replace("</head>", () => "<style>" + css + "</style></head>")
    .replace(script, () => "<script>" + js + "</script>")
    .replace("</html>", () => "<!--\n" + notices.join("\n") + "\n--></html>"),
);

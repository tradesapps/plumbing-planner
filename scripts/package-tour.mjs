// From the project root. Each viewer installs its own styles on first use.
import { build } from "esbuild";
import { readFile, writeFile } from "node:fs/promises";
const read = (file) => readFile(file, "utf8");
const outfile = process.argv[2];
if (!outfile) throw Error("Expected an HTML output path");
const { outputFiles } = await build({
  entryPoints: ["src/tour/main.ts"],
  target: "es2022",
  bundle: true,
  format: "iife",
  write: false,
  minify: true,
  loader: { ".html": "text", ".ndjson": "text" },
  plugins: [
    {
      name: "local-styles",
      setup(b) {
        b.onLoad({ filter: /\.css$/ }, async ({ path }) => {
          const css = await read(path);
          return {
            contents:
              "const s=document.createElement('style');s.textContent=" +
              JSON.stringify(css) +
              ";document.head.append(s);",
            loader: "js",
          };
        });
      },
    },
  ],
});
const js = outputFiles[0].text;
const raw = await read("tour.html");
const target = '<script type="module" src="/src/tour/main.ts"></script>';
if (outputFiles.length !== 1 || !raw.includes(target) || /<\/script/i.test(js))
  throw Error("Check embedded viewer");
const license = [
  await read("LICENSE"),
  await read("node_modules/three/LICENSE"),
].join("\n");
const html = raw
  .replace(target, () => "<script>" + js + "</script>")
  .replace("</html>", () => "<!--\n" + license + "\n-->\n</html>");
await writeFile(outfile, html);

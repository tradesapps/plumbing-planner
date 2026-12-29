import { inches } from "./bench";
import {
  compareDatums,
  elbowDXF,
  marks,
  type Comparison,
  type Model,
  type Point,
} from "./elbow-datums";
import "./bim.css";

const source =
  "https://smartbim-library-production.s3.amazonaws.com/manufacturers/85d0ca5b-7f51-444e-8b53-6000e1106548/products/";
const ids = {
  321: "618e014b-1699-4491-a48f-f37efec3b430",
  324: "c6f9a127-e41f-4182-9442-e8f3f6a012c5",
};
const catalog =
  "https://www.charlottepipe.com/uploads/documents/technical/Plastic_Pipe_Fittings_DC-DWV609.pdf";
const fixed = (n: number) => n.toFixed(5) + "″";
const id = (key: string) => document.getElementById(key)!;
document.title = "Reach · Elbow dimensions";
id("app").innerHTML = `
<header><nav><a href="./">Reach</a><a href="?demo=bench">Bench check</a></nav>
<button id="export">Download DXF ↓</button></header>
<main>
<small>CHARLOTTE PIPE &nbsp; / &nbsp; 2″ ABS &nbsp; / &nbsp; HUB × HUB</small>
<h1>Two bends, one fixed inlet</h1>
<p>Compare the catalog with the Revit table. Both layouts assume full insertion and parallel ends.</p>
<div class="controls">
<label>Elbow pair<select id="model"><option value="324">324 · 22½°</option><option value="321">321 · 45°</option></select></label>
<label>Full cut (in)<input id="cut" type="text" maxlength="24" value="4 1/2"></label>
<label>Drawing<select id="layers"><option value="both">Overlay</option><option value="catalog">Catalog</option><option value="table">Revit table</option></select></label>
<label>Inspect<select id="mark">${marks.map((k, i) => `<option value="${i}">${k}</option>`).join("")}</select></label>
</div>
<div id="warning" role="alert"></div>
<div id="comparison">
<section class="plot"><div class="legend"><span>Catalog</span><span>Table hypothesis</span><b id="status"></b></div>
<div id="diagram"></div>
<div class="caption">Long ticks show faces. Short ticks show stops. Select a point to inspect it.</div></section>
<section class="numbers" aria-live="polite"><h2 id="title"></h2><table><thead><tr><th>Inches</th><th>Catalog</th><th>Revit table</th></tr></thead><tbody id="numbers"></tbody></table>
<p id="difference"></p></section>
</div>
<footer><strong>How to read this</strong><p id="basis"></p><p>These are calculated centerlines. A Revit table cannot establish the molded shape or dry insertion. The DXF contains both layers in inches. Snap to line ends to measure. No saved job or bench readings change.</p>
<a id="manual" target="_blank" rel="noopener">Catalog PDF ↗</a> &nbsp; <a id="rfa">Revit family ZIP ↓</a></footer></main>`;
const value = (key: string) => (id(key) as HTMLInputElement).value;
const model = id("model") as HTMLSelectElement;
if (new URLSearchParams(location.search).get("model") === "321")
  model.value = "321";
const mark = id("mark") as HTMLSelectElement;
mark.value = "9";
const download = id("export") as HTMLButtonElement;

function renderDrawing(data: Comparison, selected: number) {
  const { table, catalog } = data;
  const zoom = Math.min(
    606 / Math.max(table.forward, catalog.forward),
    282 / Math.max(table.side, catalog.side),
  );
  const point = ([x, y]: Point) => [52 + x * zoom, 350 - y * zoom];
  const at = (p: Point) => point(p).join(",");
  const line = (a: Point, b: Point) => `<polyline points="${at(a)} ${at(b)}"/>`;
  const layer = value("layers");
  document.querySelectorAll<HTMLElement>(".legend span").forEach((key, i) => {
    key.style.display = layer === (i ? "catalog" : "table") ? "none" : "";
  });
  const visible = layer === "catalog" ? catalog : table;
  const step = zoom < 60 ? 1 : 0.5;
  const grid = step * zoom;
  const [x, y] = point([visible.forward, visible.side]);
  const series = (name: "catalog" | "table") => {
    if (layer !== "both" && layer !== name) return "";
    const { points, ticks } = data[name];
    const [sx, sy] = point(points[selected]);
    return `<g class="${name}"><polyline class="axis" points="${points.map(at).join(" ")}"/>
    ${ticks.map((t) => line(t.start, t.end)).join("")}
    ${points.map((p) => `<circle cx="${point(p)[0]}" cy="${point(p)[1]}" r="3.6"/>`).join("")}
    <circle class="selected" cx="${sx}" cy="${sy}" r="10"/></g>`;
  };
  id("diagram").innerHTML =
    `<svg viewBox="0 0 746 420" role="img" aria-label="Parallel offset, forward to the right and sideways up. Selected coordinates in the table.">
  <defs><pattern id="grid" width="${grid}" height="${grid}" patternUnits="userSpaceOnUse" x="52" y="350"><path d="M0 ${grid}V0H${grid}" fill="none" stroke="#dbe5e8" stroke-width="2"/></pattern></defs>
  <rect width="100%" height="100%" fill="url(#grid)"/>
  <path d="M52 350H${x}V${y}" fill="none" stroke="#90a5ac" stroke-dasharray="4 4" stroke-width="1.5"/>
  <text x="66" y="396">Inlet</text><text x="369" y="396" text-anchor="middle">Forward →</text>
  <text transform="translate(720,215) rotate(-90)" text-anchor="middle">Sideways →</text>
  <text x="${x}" y="${y - 0.4 * zoom - 10}" text-anchor="middle">Outlet</text>
  ${series("catalog")}${series("table")}</svg>`;
  const svg = id("diagram").querySelector("svg")!;
  svg.onclick = (e) => {
    const t = svg.getScreenCTM();
    if (!t) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(t.inverse());
    let best = 24,
      index = selected;
    for (const set of layer === "both" ? [table, catalog] : [visible])
      set.points.forEach((v, i) => {
        const [a, b] = point(v),
          d = Math.hypot(a - p.x, b - p.y);
        if (d < best) {
          index = i;
          best = d;
        }
      });
    mark.value = String(index);
    render();
  };
}
function read() {
  return compareDatums(model.value as Model, inches(value("cut")));
}
function render() {
  const m = model.value as Model;
  (id("manual") as HTMLAnchorElement).href =
    catalog + "#page=" + (m === "321" ? 32 : 33);
  (id("rfa") as HTMLAnchorElement).href = source + ids[m] + "/Revit.zip";
  id("basis").textContent =
    m === "324"
      ? "The 2019 ABS table gives A = 0.69″. The 2026 ABS catalog gives 0.50″. Reach keeps the catalog value. Confirm the fitting before cutting."
      : "The two sources agree on A and hub length. Both layers land on the same points.";
  let data: Comparison;
  try {
    data = read();
  } catch (e) {
    id("warning").textContent = (e as Error).message;
    id("comparison").hidden = true;
    download.disabled = true;
    return;
  }
  id("warning").textContent = "";
  id("comparison").hidden = false;
  download.disabled = false;
  const { catalog: c, table: t } = data,
    i = Number(mark.value);
  renderDrawing(data, i);
  id("title").textContent = marks[i];
  id("status").textContent = m === "321" ? "Same layout" : "Different layouts";
  id("numbers").innerHTML = [
    ["Forward", c.points[i][0], t.points[i][0]],
    ["Sideways", c.points[i][1], t.points[i][1]],
    ["To stop · A", c.a, t.a],
    ["Hub depth", c.depth, t.depth],
    ["To face · F", c.f, t.f],
    ["Exposed", c.gap, t.gap],
  ]
    .map(
      ([label, a, b], j) =>
        `<tr><th>${label}</th><td>${(+a).toFixed(j < 2 ? 5 : 3)}</td><td>${(+b).toFixed(j < 2 ? 5 : 3)}</td></tr>`,
    )
    .join("");
  id("difference").textContent =
    m === "321"
      ? "The two outlets coincide."
      : `The table puts the outlet ${fixed(t.forward - c.forward)} farther forward and ${fixed(t.side - c.side)} farther sideways.`;
}
download.onclick = () => {
  const data = read();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([elbowDXF(data)], { type: "application/dxf" }),
  );
  a.download = `abs-${data.model}-${data.cut}in.dxf`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
};
for (const key of ["model", "layers", "mark", "cut"]) id(key).oninput = render;
render();

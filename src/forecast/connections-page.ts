import { v, dist } from "../geom";
import { createSampleProject } from "../sample";
import { buildCandidates } from "../route";
import { sizeRow } from "../data/fittings";
import { hubDepth } from "../route-fit";
import type { RunSpec, Vec3 } from "../types";
import { searchJunctions, type Port } from "./junctions";

const el = (id: string) => document.getElementById(id)!;
const input = (id: string) => el(id) as HTMLInputElement;
const num = (n: number) => +n.toFixed(3);
function draw(caption: string, content: string) {
  el("plan").innerHTML =
    '<svg role="img" aria-label="' +
    caption +
    '" viewBox="0 0 320 330">' +
    content +
    "</svg><small>" +
    caption +
    "</small>";
}
function network() {
  const run = +input("run").value,
    grade = +input("grade").value;
  const y = (run * grade) / 12,
    axis = v(0, -y, run);
  const ports: Port[] = [
    { id: "A", size: 4, point: v(0, y, 0), axis },
    { id: "B", size: 2, point: v(32, 4, 8) },
    { id: "C", size: 2, point: v(50, input("low").checked ? 0.25 : 6, 25) },
  ];
  const out: Port = { id: "D", size: 4, point: v(0, 0, run), axis };
  const allowEighth = input("conditional").checked;
  const options = { allowEighth, trunkOnly: !input("share").checked };
  const { choices, trials } = searchJunctions(ports, out, options);
  const best = choices[0];
  const scale = Math.min(4, 254 / run);
  const pos = (p: Vec3) => [60 + p.x * scale, 34 + p.z * scale];
  const lines =
    best?.legs
      .map(
        (l) =>
          '<path d="M' +
          pos(l.a) +
          " L" +
          pos(l.b) +
          '" stroke="' +
          (l.size === 4 ? "#123f50" : "#087668") +
          '" stroke-width="' +
          l.size * 2.6 +
          '"/>',
      )
      .join("") ?? "";
  const label = (p: Vec3, name: string, left = false) => {
    const [x, z] = pos(p);
    return (
      '<circle cx="' +
      x +
      '" cy="' +
      z +
      '" r="6" fill="#fff" stroke="#163541" stroke-width="3"/><text x="' +
      (x + (left ? -12 : 12)) +
      '" y="' +
      (z + (!left && name.startsWith("J") ? 20 : 4)) +
      '" text-anchor="' +
      (left ? "end" : "start") +
      '">' +
      name +
      "</text>"
    );
  };
  const marks = [...ports, out]
    .map((p) =>
      label(p.point, p.id + " · " + p.size + "″", p.id === "A" || p.id === "D"),
    )
    .join("");
  const tags =
    best?.joins
      .map((j) => label(j.point, "J" + j.child, j.parent === "A"))
      .join("") ?? "";
  draw(
    "Plan view · A, B and C drain toward D. " +
      (best ? "Each J marks a 45° wye." : "Only the fixed ends are shown."),
    lines + marks + tags,
  );
  const lead =
    "<small>" +
    trials +
    " placements tried · " +
    choices.length +
    (choices.length === 1 ? " distinct layout" : " distinct layouts") +
    "</small>";
  if (!best) {
    const other = searchJunctions(ports, out, { allowEighth: true }).choices[0];
    const why = other
      ? !allowEighth && other.yellow
        ? "Enable the conditional 4″ trial to inspect the flatter main." +
          (options.trunkOnly && run === 72
            ? " Allow branches to share a run as well."
            : "")
        : "Allow branches to share a run to see another option."
      : grade < 0.125
        ? "Even ⅛″/ft needs " +
          num(run / 96) +
          "″ of fall. This main has " +
          num(y) +
          "″."
        : "Inlet C is too low for these straight connections. Raise C to compare.";
    el("result").innerHTML =
      '<h2>No layout in this search</h2><p class="fail">' +
      why +
      "</p>" +
      lead +
      "<p>Only straight runs and 45° wyes were tested. Offsets and diameter changes along a run remain open.</p>";
    return;
  }
  const direct = searchJunctions(ports, out, { allowEighth, trunkOnly: true })
    .choices[0];
  const shared = best.joins.some((j) => j.parent !== "A");
  const delta = shared
    ? direct
      ? num(direct.inches - best.inches) +
        "″ shorter than separate connections."
      : "Separate connections do not fit the short main."
    : "Both branches connect directly to the main.";
  const name = (s: string) => s.replace("@", "J");
  const rows = best.legs
    .map(
      (e) =>
        "<tr><td>" +
        name(e.from) +
        " → " +
        name(e.to) +
        "</td><td>" +
        e.feeds.join(" + ") +
        "</td><td>" +
        num(e.a.y) +
        " → " +
        num(e.b.y) +
        "</td><td>" +
        num(e.grade!) +
        "</td></tr>",
    )
    .join("");
  el("result").innerHTML =
    "<h2>" +
    (shared ? "C joins B before the main" : "Two separate wyes") +
    "</h2><p>" +
    num(best.inches) +
    "″ of centerline. " +
    delta +
    '</p><p class="' +
    (best.yellow ? "warn" : "ok") +
    '">' +
    (best.yellow
      ? "Conditional only. The 4″ main relies on ⅛″/ft and needs local approval. Each 2″ section still needs at least ¼″/ft."
      : "All straight sections meet the ¼″/ft target.") +
    "</p>" +
    best.joins
      .map(
        (j) =>
          "<p><b>J" +
          j.child +
          " · #" +
          j.part +
          " · " +
          j.sizes +
          "</b> at " +
          num(j.point.y) +
          "″ above D</p>",
      )
      .join("") +
    "<table><thead><tr><th>Section</th><th>Inlets</th><th>Height (in)</th><th>in/ft</th></tr></thead><tbody>" +
    rows +
    "</tbody></table>" +
    lead +
    "<small>Dimensions in inches. Grades use horizontal distance. Values shown to 0.001. Inlet labels track connections only.</small>";
}
function wall() {
  const width = +input("width").value;
  el("span").textContent = width + "″";
  const from = v(10, 20, 0),
    target = v(10 + width, 20, 0);
  const spec: RunSpec = {
    id: "pair",
    name: "Return",
    size: 2,
    service: "vent",
    points: [from, target],
    search: {
      from,
      target,
      mode: "vent-to-stack",
      joinY: 20,
      fromAxis: v(0, 1, 0),
      targetAxis: v(0, -1, 0),
    },
  };
  const option = buildCandidates(createSampleProject(), spec, []).find((o) =>
    o.id.endsWith(":in-wall"),
  )!;
  const reach = sizeRow("quarter-bend", "2", "ABS")!.centerToEnd! + hubDepth[2];
  const gap = dist(option.points[1], option.points[2]) - 2 * reach;
  const x = 160 - 7 * width,
    r = 160 + 7 * width,
    fail = !!option.score.hardFails;
  draw(
    "Elevation · ideal centerlines. Bars at the top mark hub reach. Dashed line shows the rejected shortcut.",
    '<path d="M' +
      x +
      " 265H" +
      r +
      '" stroke="#988d7e" stroke-width="2" stroke-dasharray="5 5"/><path d="M' +
      x +
      " 265V41H" +
      r +
      'V265" fill="none" stroke="' +
      (fail ? "#ac4126" : "#067366") +
      '" stroke-width="9"/><path d="M' +
      x +
      " 25h" +
      14 * reach +
      "v12M" +
      r +
      " 20h-" +
      14 * reach +
      'v17" fill="none" stroke="#163541" stroke-width="3"/><text y="295" x="' +
      x +
      '" text-anchor="middle">↑ IN</text><text x="' +
      r +
      '" y="295" text-anchor="middle">↓ OUT</text>',
  );
  el("result").innerHTML =
    "<h2>" +
    (fail
      ? "The hubs overlap"
      : gap === 0
        ? "The hub faces touch"
        : "A return fits the two axes") +
    '</h2><p class="' +
    (fail ? "fail" : "warn") +
    '">' +
    (option.score.fitStop ?? option.score.caution) +
    "</p><p>Two 2″ #300 quarter bends change the direction by 180°. Each needs " +
    reach +
    "″ from its center to the hub face.</p><p><b>" +
    width +
    "″ − " +
    2 * reach +
    "″ = " +
    num(gap) +
    "″</b> between faces.</p><p>Try 6″ for contact, then move below 6″ to see why the same parts stop fitting.</p><small>Vent geometry trial only. The descending leg needs inspection and is never applied automatically. No tee, street elbow or alternate size was tested here.</small>";
}
function render() {
  if (el("wall").hidden) network();
  else wall();
}
for (const mode of ["network", "return"])
  el(mode).onclick = () => {
    const pair = mode === "return";
    el("wall").hidden = !pair;
    el("inlets").hidden = pair;
    el("network").setAttribute("aria-pressed", String(!pair));
    el("return").setAttribute("aria-pressed", String(pair));
    render();
  };
document.addEventListener("input", render);
render();

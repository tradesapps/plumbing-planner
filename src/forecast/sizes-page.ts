import { sizeControl, type Control } from "./size-controls";
import { searchJunctions } from "./junctions";
import { dist } from "../geom";
import { UPC_703_2 } from "../rules";
import type { Vec3 } from "../types";
const get = (id: string) => document.getElementById(id)!;
const fixed = get("fixed") as HTMLInputElement;
const separate = get("separate") as HTMLInputElement;
const buttons = document.querySelectorAll<HTMLButtonElement>("[data-case]");
const n = (x: number) => +x.toFixed(3);
const dia = (x: number) => (x === 1.5 ? "1½" : String(x)) + "″";
const params = new URLSearchParams(location.search);
const requested = params.get("case");
let control: Control = requested === "B" || requested === "C" ? requested : "A";
type Choice = ReturnType<typeof searchJunctions>["choices"][number];
function draw(input: ReturnType<typeof sizeControl>, best?: Choice) {
  const {
    ports: [p, s],
    out,
  } = input;
  const scale = 346 / out.point.x;
  const y = s.point.z > 0 ? 67 : 150;
  const pos = (pt: Vec3) => [33 + pt.x * scale, y + pt.z * scale];
  function label(pt: Vec3, txt: string, dy: number, color = "#123e4b") {
    const [x, z] = pos(pt);
    return (
      '<circle cx="' +
      x +
      '" cy="' +
      z +
      '" r="7" fill="' +
      color +
      '" stroke="white" stroke-width="2"/><text x="' +
      x +
      '" y="' +
      (z + dy) +
      '" text-anchor="middle">' +
      txt +
      "</text>"
    );
  }
  const lines =
    best?.legs
      .map(
        (e) =>
          '<path stroke="' +
          (e.size === p.size ? "#0b7566" : "#244b64") +
          '" stroke-width="' +
          (e.size * 2.6 + 1) +
          '" d="M' +
          pos(e.a) +
          " L" +
          pos(e.b) +
          '"/>',
      )
      .join("") ?? "";
  const mark = best
    ? label(
        best.joins[0].point,
        "J · #" + best.joins[0].part,
        s.point.z > 0 ? -20 : 30,
      ) +
      best.increasers
        .map((i) =>
          label(i.point, "I · #" + i.part, s.point.z > 0 ? -20 : 30, "#b75a14"),
        )
        .join("")
    : "";
  const last = best?.legs.find((e) => e.to === out.id)?.size ?? out.size;
  get("diagram").innerHTML =
    '<svg viewBox="0 0 412 222" role="img" aria-label="' +
    get("answer").textContent +
    '"><defs><pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M0 20V0H20" fill="none" stroke="#dfece6"/></pattern></defs><rect width="100%" height="100%" fill="url(#grid)"/>' +
    lines +
    mark +
    label(p.point, "P · " + dia(p.size), 26) +
    label(s.point, "S · " + dia(s.size), s.point.z > 0 ? 30 : -22) +
    label(out.point, "D · " + dia(last), 26) +
    "</svg>";
}
function render() {
  buttons.forEach((b) =>
    b.setAttribute("aria-pressed", String(control === b.dataset.case)),
  );
  const c = control === "C";
  get("fixedLabel").hidden = c;
  get("separateLabel").hidden = !c;
  const input = sizeControl(control);
  const { ports, out, sizing } = input;
  if (!c && fixed.checked) sizing.largerOutlets = [];
  sizing.integrated = !c || !separate.checked;
  const { choices } = searchJunctions(ports, out, { sizing });
  const best = choices[0];
  const total = sizing.loads.P + sizing.loads.S;
  const limit = UPC_703_2.horizontalDfu[ports[0].size];
  get("load").textContent =
    "P " + sizing.loads.P + " + S " + sizing.loads.S + " = " + total + " DFU";
  get("hint").textContent = c
    ? "The same two 1½″ inlets feed a 2″ outlet in both arrangements. Change which wyes are available to compare."
    : "A and B share the same positions and grades. The future outlet accepts 3″ or 4″ unless you hold it to 3″.";
  get("summary").className = best ? "" : "blocked";
  get("answer").textContent = !best
    ? "The fixed outlet is too small"
    : best.increasers.length
      ? "Increase before the wye"
      : best.joins[0].through !== best.joins[0].outlet
        ? "One wye does both jobs"
        : "Keep the 3″ main";
  draw(input, best);
  if (!best) {
    get("summary").textContent =
      total +
      " DFU exceed the " +
      limit +
      " DFU limit at D. Enlarging upstream and reducing again at the outlet is forbidden.";
    get("fit").textContent =
      "Release the outlet to compare the 4″ option, or try B with one less DFU.";
    get("sections").replaceChildren();
    get("detail").textContent = "";
    return;
  }
  const j = best.joins[0],
    i = best.increasers[0];
  const main = best.legs.find((e) => e.from === "@S")!;
  const here = n(dist(ports[0].point, j.point));
  get("summary").textContent = c
    ? i
      ? "Without a changing barrel, the search selects two fittings. The 1½″ main must grow before the two loads meet."
      : "Both arrangements fit. A single wye combines the two 1 DFU inlets and increases the main to 2″, saving one fitting."
    : total > limit
      ? "The 3″ limit is " +
        limit +
        " DFU. A 4″ outlet is needed by the time the flows join. Increasing after J would leave an overloaded section."
      : "At exactly " +
        limit +
        " DFU, 3″ still works. A separate increaser would add a fitting without solving a load problem.";
  const parts = i
    ? "<p><b>I · #102 · " +
      dia(i.before) +
      " → " +
      dia(i.after) +
      "</b><br>Center " +
      n(i.station) +
      "″ from P, midway in the available space. Allowing for the body and adjacent hubs gives a center range of " +
      n(i.first) +
      "–" +
      n(i.last) +
      "″.</p>"
    : "";
  get("fit").innerHTML =
    parts +
    "<p><b>J · #" +
    j.part +
    " · " +
    j.sizes.replaceAll("1.5", "1½") +
    "</b><br>Center " +
    here +
    "″ from P. The " +
    dia(j.through) +
    " run and " +
    dia(j.side) +
    " side inlet feed a " +
    dia(main.size) +
    " outlet.</p>";
  const name = (id: string) =>
    id === "@S" ? "J" : id.startsWith("@@") ? "I" : id;
  get("sections").innerHTML =
    "<table><thead><tr><th>Section</th><th>Pipe</th><th>DFU</th><th>Height (in)</th><th>in/ft</th></tr></thead><tbody>" +
    best.legs
      .map(
        (e) =>
          "<tr><td>" +
          name(e.from) +
          " → " +
          name(e.to) +
          "</td><td>" +
          dia(e.size) +
          "</td><td>" +
          e.dfu +
          "</td><td>" +
          n(e.a.y) +
          " → " +
          n(e.b.y) +
          "</td><td>" +
          n(e.grade!) +
          "</td></tr>",
      )
      .join("") +
    "</tbody></table>";
  get("detail").textContent =
    "Each section meets ¼″/ft. Heights are above D. Distances follow the pipe centerline. The listed sizes of each wye are outlet × run inlet × side inlet. Rounded to 0.001″.";
}
buttons.forEach(
  (b) =>
    (b.onclick = () => {
      control = b.dataset.case as Control;
      if (control === "C") fixed.checked = false;
      separate.checked = false;
      render();
    }),
);
fixed.onchange = separate.onchange = render;
render();

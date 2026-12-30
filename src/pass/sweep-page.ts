import "../bay/style.css";
import "../bay/tags.css";
import "./join.css";
import "./end.css";
import "./vent.css";
import "./reverse.css";
import "./head.css";
import "./sweep.css";
import { direct } from "./direct";
import { headerSite, head, headPacket } from "./head";
import { headScene, type Lens } from "./head-scene";
import { tieRange, type Range } from "./tie-range";
const e = (n: string) => document.getElementById(n) as HTMLInputElement;
const txt = (n: string, s: string) => (e(n).textContent = s);
const pressed = (b: HTMLElement, v: boolean) =>
  b.setAttribute("aria-pressed", String(v));
const fmt = (x: number) => +x.toFixed(6) + "″";
const lenses = Array.from(
  document.querySelectorAll<HTMLButtonElement>("[data-lens]"),
);
function load(data?: { job: Record<string, unknown> }) {
  const { site, station, allow } = headerSite(data);
  if (!allow || (data && Number(data.job.ventSize) !== 2)) throw Error();
  const base = direct(site, "inclined", "table", 1, 2.625);
  const width = site.low.wall.face;
  const { stackX } = site.low.wall;
  if (
    !base.pass ||
    Math.abs(stackX - base.t.end.x) < 35 ||
    Math.abs(station) > 15 ||
    Math.abs(stackX) > 980 ||
    Math.abs(base.t.end.x) > 980
  )
    throw Error();
  return { station, base, width, local: !!data };
}
const choices = ["321", "323"].flatMap((part) =>
  (["table", "print"] as const).map((source) => ({
    part: part as Range["part"],
    source,
  })),
);
function calculate(ctx: ReturnType<typeof load>, free: boolean) {
  const { base, station, width } = ctx;
  const minimum = +e("minimum").value,
    reserve = +e("reserve").value,
    limit = +e("limit").value;
  const depth: Range["depth"] = free ? [1.5, width - 1.5] : [station, station];
  return choices.map(({ source, part }) => {
    const request = { source, part, depth, minimum, reserve, limit };
    const u = tieRange(base, request);
    const model =
      u.witness ??
      head(
        base,
        free ? width / 2 : station,
        -1,
        1.5,
        2.125,
        true,
        { part, cut: 1.5, hand: -1 },
        source,
      );
    return { ...u, model, request };
  });
}
let ctx = load(),
  free = true,
  selected = 1,
  lens: Lens = "end",
  tags = true,
  wood = true,
  id = 0;
const scene = headScene(e("space"), focus);
let rows: ReturnType<typeof calculate>;
function focus(n: Lens) {
  lens = n;
  draw(true);
}
function draw(move = false) {
  const r = rows[selected],
    q = r.model,
    t = q.fitting!;
  const found = !!r.witness,
    empty = r.status === "excluded";
  const stat = found ? "Candidate" : empty ? "Excluded in range" : "Unresolved";
  const depth = Math.abs(t.join.z - ctx.station);
  const near = Math.min(t.bend, t.barrel);
  const msg = found
    ? (depth > 1e-8
        ? "Stack moved " + fmt(depth) + ". "
        : "Entered depth retained. ") +
      "Stack clearance " +
      fmt(near) +
      ". " +
      (near < 1 / 32
        ? "Sensitive to small profile differences."
        : "Check the actual parts.")
    : empty
      ? "All four roll pairs ruled out within these limits. The view shows one failed example."
      : "The interval budget ended with " +
        r.open +
        " ranges still open. The view is illustrative only.";
  txt(
    "source",
    ctx.local ? "Local section · held riser" : "Example · held riser",
  );
  txt(
    "domain",
    free
      ? "Allow a new depth from 1½″ to " +
          fmt(ctx.width - 1.5) +
          ". Original " +
          fmt(ctx.station) +
          "."
      : "Only the entered depth of " + fmt(ctx.station) + ".",
  );
  txt(
    "readout",
    found
      ? "Nominal candidate"
      : empty
        ? "Example only · excluded"
        : "Example only · unfinished",
  );
  e("readout").dataset.tone = found && near >= 1 / 32 ? "ok" : "warn";
  e("choices").innerHTML = rows
    .map(
      (v, k) =>
        `<button data-index="${k}" data-status="${v.status}" aria-pressed="${selected === k}"><strong>${v.request.part}</strong> ${v.request.source === "print" ? "Catalog" : "Revit"}<span>${v.witness ? "Candidate" : v.status === "excluded" ? "Excluded" : "Unresolved"}</span></button>`,
    )
    .join("");
  e("result").className =
    found && near >= 1 / 32 ? "clear" : empty ? "wood" : "allowance";
  e("result").innerHTML =
    "<h2>" + stat + " · " + r.checked + " checks</h2><p>" + msg + "</p>";
  const notes = found
    ? [
        ["Stack depth", fmt(t.join.z)],
        ["First cut", fmt(q.link)],
        ["Straight cut", fmt(q.run)],
        ["Final connector", t.part === "323" ? "Street spigot" : fmt(t.cut)],
        ...(t.part === "323" ? [] : [["Visible pipe", fmt(t.cut - 1.374)]]),
        ["Branch to wall", fmt(t.bend)],
        ["Barrel to wall", fmt(t.barrel)],
        ["Turn to stud", fmt(t.passStud)],
      ]
    : [
        ["Open intervals", r.open],
        ...Object.entries(r.rejected).map(([k, v]) => ["Rejected · " + k, v]),
      ];
  e("metrics").innerHTML = notes
    .map(([k, v]) => "<span>" + k + "</span><b>" + v + "</b>")
    .join("");
  e("save").hidden = !found;
  pressed(e("fixed"), !free);
  pressed(e("free"), free);
  pressed(e("wood"), wood);
  pressed(e("tags"), tags);
  for (const b of lenses) pressed(b, b.dataset.lens === lens);
  scene.draw(q, lens, 0, wood, tags, move);
}
function solve() {
  rows = calculate(ctx, free);
  draw(true);
}
for (const b of lenses) b.onclick = () => focus(b.dataset.lens as Lens);
for (const n of ["minimum", "reserve", "limit"]) e(n).onchange = solve;
e("choices").onclick = (ev) => {
  const b = (ev.target as HTMLElement).closest("button");
  if (b) {
    selected = Number(b.dataset.index);
    draw(true);
  }
};
e("fixed").onclick = () => {
  free = false;
  solve();
};
e("free").onclick = () => {
  free = true;
  solve();
};
e("wood").onclick = () => {
  wood = !wood;
  draw();
};
e("tags").onclick = () => {
  tags = !tags;
  draw();
};
e("plus").onclick = () => scene.zoom(1.35);
e("minus").onclick = () => scene.zoom(1 / 1.35);
e("save").onclick = () => {
  const { witness, request } = rows[selected];
  if (!witness) return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify({ ...headPacket(witness), request }, null, 2)], {
      type: "application/json",
    }),
  );
  a.download = "Reach-continuous-cut.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
function init(local = false) {
  selected = 1;
  free = !local;
  tags = wood = true;
  lens = "end";
  e("minimum").value = "1.374";
  e("reserve").value = "0";
  e("limit").value = "2048";
  txt("error", "");
  solve();
}
e("reset").onclick = () => {
  id++;
  e("file").value = "";
  ctx = load();
  init();
};
e("file").onchange = async () => {
  const file = e("file").files?.[0];
  if (!file) return;
  const key = ++id;
  try {
    const data = JSON.parse(await file.text());
    if (key !== id) return;
    if (!data?.job) throw Error();
    const c = load(data);
    calculate(c, false);
    ctx = c;
    init(true);
  } catch {
    if (key === id) txt("error", "Unsupported job. Previous section retained.");
  }
};
init();

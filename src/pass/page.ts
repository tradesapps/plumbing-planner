import "../bay/style.css";
import "../bay/tags.css";
import "./style.css";
import { scene, type View } from "./scene";
import { control, fromJob, type Profile } from "./profile";
import { check, first, type Trial } from "./check";
import { plot } from "./plot";

const el = (id: string) => document.getElementById(id)!;
const input = (id: string) => el(id) as HTMLInputElement;
const fmt = (n: number) => (Math.abs(n) < 0.00005 ? 0 : n).toFixed(4) + "″";
let p = control(),
  t: Trial = { ...first },
  r = check(p, t),
  selected = 0,
  view: View = "orbit",
  wood = true,
  tags = true;
const stage = scene(el("space"), select);

function select(i: number) {
  selected = i;
  redraw(view === "face");
}
function redraw(reframe = false) {
  stage.draw(p, r, selected, wood, tags, view);
  if (reframe) stage.frame(p, r, view, selected);
  el("plot").innerHTML = plot(r, selected, t.uncertainty);
  el("plot")
    .querySelectorAll<SVGElement>("[data-gate]")
    .forEach((g) => {
      g.onclick = () => select(+g.dataset.gate!);
      g.onkeydown = (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          select(+g.dataset.gate!);
        }
      };
    });
  const h = r.rows[selected];
  el("readout").textContent =
    `J${h.index} · ${fmt(Math.abs(h.offset))} ${Math.abs(h.offset) < 0.00005 ? "offset" : h.offset < 0 ? "above center" : "below center"}`;
  document
    .querySelectorAll<HTMLElement>("[data-row]")
    .forEach((b) =>
      b.setAttribute("aria-pressed", String(+b.dataset.row! === selected)),
    );
  document
    .querySelectorAll<HTMLElement>("[data-view]")
    .forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.view === view)),
    );
}
function render(reframe = false) {
  t = {
    ...t,
    grade: +input("grade").value,
    extra: +input("extra").value,
    uncertainty: +input("error").value,
  };
  r = check(p, t);
  const isRecorded = t.model === "as-entered",
    blocked = r.state.endsWith("blocked");
  el("source").textContent =
    (p.source === "job"
      ? "Saved job · shower toward main"
      : "Example · level bores") + (isRecorded ? "" : " · hypothetical");
  el("subtitle").textContent =
    `${r.rows.length} openings over ${+r.span.toFixed(3)}″. ${isRecorded ? "Keep the holes fixed and check the required drop." : "Test centers following the grade. The original openings are unchanged in your file."}`;
  el("given").setAttribute("aria-pressed", String(isRecorded));
  el("pitched").setAttribute("aria-pressed", String(!isRecorded));
  const conflict = r.state === "center-blocked" ? r.center : r.faces;
  const proof = r.state === "center-blocked" ? conflict.center : conflict.faces;
  const who =
    conflict.start === conflict.end
      ? `J${conflict.start} alone`
      : `J${conflict.start} to J${conflict.end}`;
  const physical = t.extra ? check(p, { ...t, extra: 0 }) : r;
  const title = blocked
    ? t.extra && !physical.state.endsWith("blocked")
      ? "Allowance cannot fit"
      : "Not enough room for fall"
    : r.state === "straight"
      ? "Straight pipe clears"
      : r.state === "uncertain"
        ? "Heights need confirmation"
        : "No conclusion on other routes";
  const body = blocked
    ? `${who} · ${fmt(proof.shortfall)} short${t.uncertainty ? " even with favorable height errors" : ""}. ${physical.state === "straight" ? "The pipe itself clears." : r.state === "center-blocked" ? "Adding turns cannot fix this deficit through the same openings." : "This check includes both faces of the wood."}`
    : r.state === "straight"
      ? `The line shown has ${fmt(r.edge)} minimum radial room at the modeled heights. Check both ends separately.`
      : r.state === "uncertain"
        ? "The entered heights conflict, but a straight line could fit within the selected uncertainty. The picture still shows the entered heights."
        : "One constant grade misses. The necessary fall test leaves other paths open.";
  const box = el("result");
  box.className = blocked
    ? physical.state.endsWith("blocked")
      ? "wood"
      : "allowance"
    : r.state === "straight"
      ? "clear"
      : "neutral";
  box.innerHTML = `<h2>${title}</h2><p>${body}</p>`;
  const line = (name: string, value: string) =>
    `<div><span>${name}</span><b>${value}</b></div>`;
  el("calculation").innerHTML = blocked
    ? `<h2>${r.state === "center-blocked" ? "At the joist centers" : "Across the wood faces"}</h2>${line("Minimum fall", fmt(proof.required))}${line("Most the openings allow", fmt(proof.available))}${line("Shortfall", fmt(proof.shortfall))}`
    : `<h2>At the entered dimensions</h2>${line("Fall across centers", fmt(r.span * r.slope))}${line(r.edge < 0 ? "Worst radial overlap" : "Tightest radial margin", fmt(Math.abs(r.edge)))}`;
  el("sensitivity").textContent =
    r.estimate === null
      ? "Moving the center alone cannot make an individual bore large enough at this grade."
      : r.estimate > 0
        ? `The best straight comparison would need up to ${fmt(r.estimate)} change per center in opposite directions. A shared datum error cancels out.`
        : "No height change is needed for the line shown.";
  el("inspect").innerHTML =
    `<p>Selected grade through both wood faces. Negative margin means overlap with the checked diameter.</p><div class="cuthead"><span>Joist</span><span>Depth</span><span>Margin</span></div>${r.rows.map((h, i) => `<button class="cut" data-row="${i}"><b>J${h.index}</b><span>${fmt(h.depth)}</span><span>${fmt(h.margin)}</span></button>`).join("")}`;
  document
    .querySelectorAll<HTMLElement>("[data-row]")
    .forEach((b) => (b.onclick = () => select(+b.dataset.row!)));
  redraw(reframe);
}
function load(profile: Profile) {
  p = profile;
  t = { ...first, grade: p.grade };
  selected = 0;
  view = "orbit";
  if (
    ![...Array.from((el("grade") as HTMLSelectElement).options)].some(
      (o) => +o.value === p.grade,
    )
  )
    (el("grade") as HTMLSelectElement).add(
      new Option(p.grade + "″", String(p.grade)),
    );
  input("grade").value = String(p.grade);
  input("error").value = input("extra").value = "0";
  el("errorMessage").textContent = "";
  render(true);
}
for (const id of ["extra", "grade", "error"])
  el(id).onchange = () => render(true);
el("given").onclick = () => {
  t.model = "as-entered";
  render(true);
};
el("pitched").onclick = () => {
  t.model = "regraded";
  render(true);
};
document.querySelectorAll<HTMLElement>("[data-view]").forEach(
  (b) =>
    (b.onclick = () => {
      view = b.dataset.view as View;
      redraw(true);
    }),
);
el("wood").onclick = () => {
  el("wood").setAttribute("aria-pressed", String((wood = !wood)));
  redraw();
};
el("tags").onclick = () => {
  el("tags").setAttribute("aria-pressed", String((tags = !tags)));
  redraw();
};
el("plus").onclick = () => stage.zoom(1.25);
el("minus").onclick = () => stage.zoom(0.8);
el("reset").onclick = () => load(control());
el("file").onchange = async () => {
  const f = input("file").files?.[0];
  if (!f) return;
  try {
    if (f.size > 5e6) throw Error("Choose a job file under 5 MB.");
    const parsed = fromJob(JSON.parse(await f.text()));
    load(parsed);
    document.querySelector("aside")!.scrollTop = 0;
  } catch (e) {
    el("errorMessage").textContent =
      "Previous section retained. " +
      (e instanceof Error ? e.message : "Invalid job.");
  }
  input("file").value = "";
};
el("save").onclick = () => {
  const url = URL.createObjectURL(
    new Blob(
      [
        JSON.stringify(
          {
            section: p,
            trial: t,
            result: r,
            scope:
              "Required circular openings and fall only. End heights free.",
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    ),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "Reach-fall.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
const embedded = el("local-profile")?.textContent;
load(embedded ? JSON.parse(embedded) : control());

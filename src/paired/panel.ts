import { svg } from "../wall/icons";
import { names } from "../wall/model";
import { fittingLabels } from "../wall/bodies";
import { layouts, type TubeId, type Assembly, type Layout } from "./assembly";
import { fixedBound, checkAssembly } from "./verify";
import type { Plan } from "./plan";
import type { PickId } from "./scene";

export const size = (x: number) => x.toFixed(3) + "″";
const desc: Record<Layout, string> = {
  fixed: "A at 24″ and B at 30″. Keep both plates and both deck holes.",
  keepA: "Hold A’s openings at 24″. Try four new centers for B.",
  flexible:
    "New framing. Four opening positions per wall. The joist stays put.",
  reserve: "New A openings. Keep B’s smaller 2½″ bores at 30″.",
};
export function title(id: PickId) {
  if (id === "bridge") return "Link pipe";
  if (id === "inlet") return "Main inlet";
  if (id === "outlet") return "Main outlet";
  const [side, part] = id.split(".");
  return (
    side +
    " · " +
    ({ ...names, ...fittingLabels } as Record<string, string>)[part]
  );
}
export function pinButton(p: Plan, id: TubeId) {
  const held = p.pins.some((q) => q.id === id);
  return held || p.chosen.status === "fit"
    ? `<button class="freeze" data-pin="${id}" aria-pressed="${held}">${svg("pin")}${held ? "Release" : "Pin"}</button>`
    : "";
}
export function heading(p: Plan) {
  return `<p>${desc[p.site]}</p><div id="held">${p.pins.map((q) => `<button data-pin="${q.id}" title="Release">${svg("pin")}${title(q.id)} ${svg("close")}</button>`).join("")}</div>`;
}
function verdict(p: Plan) {
  const r = p.chosen,
    d = r.main.gap;
  const [tone, h, text] =
    r.status === "overlap"
      ? [
          "bad",
          "Wyes overlap",
          `The sockets need 8″ between centers. This pair is ${size(-d)} short. Both walls pass separately${r.B.reserve ? " except for the B opening allowance" : ""}.`,
        ]
      : r.status === "unresolved"
        ? [
            "warn",
            "Unresolved clearance",
            "The separation test was inconclusive.",
          ]
        : r.status === "branch"
          ? [
              "bad",
              "Branch blocked",
              [
                ...r.A.model.issues.map((i) => "A · " + i),
                ...r.B.model.issues.map((i) => "B · " + i),
              ].join(", "),
            ]
          : r.status === "reserve"
            ? [
                "warn",
                "B needs more clearance",
                `The pipe clears the wood by ${size(r.B.independent.physical[0])}. B misses the requested extra diameter by ${size(-2 * r.B.independent.reserve[0])}. No waiver applied.`,
              ]
            : d < 0.125
              ? [
                  "warn",
                  "Very tight nominal fit",
                  `Only ${size(d)} between socket faces. Verify the molded hubs and installation sequence.`,
                ]
              : [
                  "good",
                  "Both drains fit",
                  `The link has ${size(d)} exposed between sockets. All 15 cuts replay under the stated assumptions.`,
                ];
  return `<div class="verdict ${tone}"><div>${svg(tone === "good" ? "check" : "warn")}<b>${h}</b></div><p>${text}</p></div>`;
}
function bar(r: Assembly) {
  const distance = r.main.separation;
  const g = r.main.gap;
  // Distances are along the main between wye centers. Draw socket
  // takeoffs to scale even if the downstream inlet extends past A.
  const left = 36 + Math.max(0, 5.625 - distance) * 20,
    right = left + 20 * distance;
  return `<svg class="linkbar" viewBox="0 0 336 83" role="img" aria-label="Spacing along the main. First fitting takes 2.375 inches, second takes 5.625 inches.">
 <path d="M${left} 20H${right}" stroke="#adbcc0"/><text x="168" y="13">${size(distance)} center to center</text>
 <rect x="${left}" y="32" height="20" width="47.5" fill="#41758a"/>
 <rect x="${right - 112.5}" y="32" height="20" width="112.5" fill="#7499a8"/>
 <rect x="${Math.min(left + 47.5, right - 112.5)}" y="32" height="20" width="${Math.abs(g) * 20}" fill="${g < 0 ? "#dd5236" : "#ecad49"}"/>
 <path d="M${left} 16v41M${right} 16v41" stroke="#223f50" stroke-width="1.5"/>
 <text x="168" y="73" fill="${g < 0 ? "#ac391f" : "#284d57"}">${size(Math.abs(g))} ${g < 0 ? "overlap" : "exposed"} · ${size(2.375)} + ${size(5.625)} occupied</text></svg>`;
}
const cell = (r: Assembly) => `${r.A.placement.x} / ${r.B.placement.x}`;
export function explore(p: Plan) {
  const layout = layouts[p.site],
    r = p.chosen;
  const grid = layout.a
    .map(
      (a) =>
        `<b>${a}″</b>` +
        layout.b
          .map((b) => {
            const rows = p.rows.filter(
              (q) => q.A.placement.x === a && q.B.placement.x === b,
            );
            const fit = rows.filter((q) => q.status === "fit").length;
            const near = rows.filter((q) => q.status === "reserve").length;
            const v = fit || near;
            return `<button data-row="${p.rows.indexOf(rows[0])}" ${rows.length ? "" : "disabled"} aria-pressed="${a === r.A.placement.x && b === r.B.placement.x}" class="${fit ? "good" : near ? "warn" : "other"}" aria-label="A ${a}, B ${b}, ${rows.length ? fit + " fits, " + near + " allowance misses" : "held out"}">${rows.length ? (near ? v + "*" : v) : "–"}</button>`;
          })
          .join(""),
    )
    .join("");
  const trial = p.rows.filter((q) => cell(q) === cell(r));
  const passing = trial.filter((q) =>
    ["fit", "reserve"].includes(q.status),
  ).length;
  return `${verdict(p)}${bar(r)}
 <h2>Opening centers <small>${p.verified.length} fits / ${p.rows.length} pairs</small></h2>
 <div class="matrix" style="--n:${layout.b.length}"><b>A ↓ B →</b>${layout.b.map((b) => `<b>${b}″</b>`).join("")}${grid}</div>
 <p class="legend">${p.site === "reserve" ? "* Allowance misses only. No full fit." : "Numbers count passing grade pairs."} ${p.pins.length ? "Dashes would move a pin." : "Four grades per wall."}</p>
 <h2>Selected grades <small>inches of fall per foot</small></h2>
 <div class="pairrow"><span>A · X ${r.A.placement.x}″ <b>${r.A.placement.grade}″</b></span><span>B · X ${r.B.placement.x}″ <b>${r.B.placement.grade}″</b></span></div>
 <div class="cycle"><button data-cycle="-1" aria-label="Previous pair">‹</button><span>Pair ${trial.indexOf(r) + 1} of ${trial.length} · ${passing} ${p.site === "reserve" ? "near" : "fit"}</span><button data-cycle="1" aria-label="Next pair">›</button></div>
 ${p.site === "fixed" ? '<button class="primary" data-trial="keepA">Keep A and try new B openings ' + svg("go") + "</button>" : p.site === "keepA" ? '<button class="primary" data-trial="flexible">Try both walls in new framing ' + svg("go") + "</button>" : r.status === "fit" ? `<button class="primary" data-tab="cuts">Inspect and pin a cut ${svg("go")}</button>` : ""}
 <p class="limit">${p.site === "fixed" ? "Even aiming off center cannot recover these wyes. See Evidence." : "Opening changes are separate design trials. Counts cover the menu only."}</p>`;
}
export function cycle(p: Plan, step: number) {
  const list = p.rows.filter((q) => cell(q) === cell(p.chosen));
  return list[(list.indexOf(p.chosen) + step + list.length) % list.length];
}
export function cuts(p: Plan) {
  const r = p.chosen;
  if (r.status !== "fit" && r.status !== "reserve")
    return (
      verdict(p) +
      `<p>There is no valid cut list for this pair.</p><button class="primary" data-tab="explore">Compare pairs</button>`
    );
  const rows = (Object.keys(r.cuts) as TubeId[])
    .map(
      (id) =>
        `<div><button data-part="${id}">${title(id)}</button><span>${size(r.cuts[id].cut)}</span>${pinButton(p, id)}</div>`,
    )
    .join("");
  return `<h2>Cut ends <small>${p.verified.length} fits remain</small></h2>
 <p>${r.status === "reserve" ? "Diagnostic lengths only. The opening allowance fails." : "Pin a pipe to keep both endpoints exact. Pick another opening pair in Options."}</p>
 <div class="partbook">${rows}</div><button class="primary" data-tab="explore">Back to options</button>`;
}
export function evidence(p: Plan) {
  const r = p.chosen,
    bound = fixedBound(r.A.placement.x, r.B.placement.x);
  const valid = ["fit", "reserve"].includes(r.status);
  const q = valid ? checkAssembly(r, p.pins) : null;
  const a = p.batch.A.filter((a) => a.ok).length,
    b = p.batch.B.filter((b) => b.ok).length;
  return `${verdict(p)}
 <h2>Can another grade help?</h2>
 <p>${bound.excluded ? `At these two centers even the generous spacing bound is under ${(Math.ceil(bound.upperAlongMain * 1000) / 1000).toFixed(3)}″. The wyes need 8″. This rules out this pattern even with off-center drops, all wall grades from ¼ to ½″/ft and no extra allowance.` : "The conservative spacing limit does not exclude these centers. Counts cover only the four centered grades and listed opening locations."}</p>
 <h2>Where did the options go?</h2>
 <p>Before pins, A alone passes ${a}/${p.batch.A.length} and B passes ${b}/${p.batch.B.length}. Of ${a * b} combinations passing both walls, ${p.batch.rows.filter((x) => x.A.ok && x.B.ok && x.status === "overlap").length} overlap at the sockets.</p>
 <p>${p.verified.length} full fits and ${p.near.length} allowance-only misses remain in ${p.rows.length} listed pairs after pins.</p>
 ${q ? `<h2>Replay from cut ends</h2><p>Largest joint error ${q.residual.toExponential(2)}″. ${q.ok ? "The ends, directions, grades and openings agree." : "Flagged " + q.errors.join(", ") + "."} Link cut ${size(r.main.bridge.cut)} includes 1½″ seated at each end.</p>` : ""}
 <h2>Field limits</h2><p>Two walls flanking a service space. One common 3″ main, one joist, free terminal axes. Nominal PVC 300, 304, 401 and 601 parts. The fixture and trap are upstream of this test. Confirm actual shapes, grades, vent use, access and framing. Other connection patterns remain open.</p>
 <a href="/study.html">Explore continuous grades for a single wall</a>`;
}

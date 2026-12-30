import { dropPanel, collision } from "./drop-panel";
import { linkPanel } from "./link-panel";
import { surveyPanel, surveyHandler } from "./survey-panel";
import { roomComparison, otherPlacement } from "./room-panel";
import { pinEvidence } from "./pin-panel";
import { terminalInputs, terminalOutput } from "./terminal-panel";
import { spacingPanel } from "./spacing-panel";
import { radius } from "./slide";
import { svg } from "../wall/icons";
import {
  examples,
  budgets,
  errors,
  policies,
  sensitivity,
  select,
  solve,
  type Settings,
  type Trial,
} from "./trial";
import type { Policy } from "./search";
import type { Assembly, TubeId } from "./assembly";
import { title, datumTable } from "./panel";
type Picked = NonNullable<ReturnType<typeof select>>;
const inches = (n: number, dec = 5) =>
  (Math.abs(n) < 0.5 * 10 ** -dec ? 0 : n).toFixed(dec) + "″";
const status = (tone: string, head: string, desc: string) =>
  `<div class="verdict ${tone}"><div>${svg(tone === "good" ? "check" : "warn")}<b>${head}</b></div><p>${desc}</p></div>`;

function graph(row: Picked) {
  const q = row.choice,
    w = q.window;
  if (q.secondCut)
    return `<div class="balanceCard"><h2>Four 45° elbows <small>A upstream</small></h2><div class="locate"><button data-inspect="A.middle">A · ${inches(q.cut, 5)}</button><button data-inspect="B.middle">B · ${inches(q.secondCut, 5)}</button></div><p>Connector cuts include insertion. Both pairs run at ⅜″/ft. Same link and holes, with A upstream.</p></div>`;
  if (!w) return "<p>The straight branch needs no offset connector.</p>";
  const tick = 1 / 16;
  const start = Math.floor(w.lo * 16) / 16 - tick / 2,
    end = Math.ceil(w.hi * 16) / 16 + tick / 2;
  const x = (v: number) => 14 + (312 * (v - start)) / (end - start);
  const marks = Array.from(
    { length: Math.round((end - start) * 16) },
    (_, i) => start + (i + 0.5) * tick,
  );
  return `<h2>Connector cut <small>${inches(q.cut, 6)}</small></h2>
 <svg class="interval" viewBox="0 0 340 76" role="img" aria-label="Cut interval with sixteenth-inch marks. Selected length ${inches(q.cut, 6)}">
 <rect x="14" y="27" width="312" height="10" fill="#dfe6e8" rx="4"/>
 <rect x="${x(w.lo)}" y="26" height="12" width="${x(w.hi) - x(w.lo)}" fill="#00806d"/>
 ${marks.map((m) => `<path d="M${x(m)} 25v16" stroke="${m >= w.lo && m <= w.hi ? "#c5f5e6" : "#637d86"}"/>`).join("")}
 <path d="M${x(q.cut)} 17v31" stroke="#182f39" stroke-width="2.5"/>
 <path d="M${x(q.cut) - 5} 12h10l-5 7z" fill="#182f39"/>
 <g fill="#374c57" font-size="12"><text x="14" y="65">${inches(w.lo, 6)} min</text><text x="326" y="65" text-anchor="end">${inches(w.hi, 6)} max</text></g></svg>
 <p>${w.tape ? `${w.tape.count} sixteenth-inch mark${w.tape.count === 1 ? "" : "s"} in the socket range.${w.tape.count === 1 ? " Only " + inches(w.tape.first, 4) + "." : ""}` : `No 1/16″ mark fits between the green limits at these grades. ${row.r.A.placement.x === row.r.A.site.center && row.r.B.placement.x === row.r.B.site.center ? "Other grades may allow a tape mark." : "The tape policy checks centered pipes with bends on A only."}`}</p>`;
}

function field(row: Picked, s: Settings) {
  const r = sensitivity(row, s.error);
  const desc =
    r.verdict === "contact"
      ? `Pipe could enter wood by ${inches(-r.air)}.`
      : r.verdict === "allowance"
        ? `The pipe still clears by ${inches(r.air)}. The allowance is short by ${inches(-r.spare)} radially.`
        : `The requested allowance still has ${inches(r.spare)} of radial space.`;
  return `<h2>Center error <small>Fixed pipe · either wall</small></h2>
 <div class="segments">${errors.map((e, i) => `<button aria-pressed="${e === s.error}" data-error="${e}">${["None", "±1/64″", "±1/32″", "±1/16″"][i]}</button>`).join("")}</div>
 <p class="explain">${desc} Worst case along the wall only.</p>`;
}
function answer(row: Picked) {
  const q = row.choice;
  const mark = q.secondCut
    ? "Two bends on each wall"
    : q.cut
      ? "Two 45° bends on " + q.offsetSide
      : "Straight branches";
  if (q.status === "reserve")
    return status(
      "warn",
      "Clearance short",
      `${mark}. The pipe clears the wood, but it needs ${inches(-2 * q.clearance)} more opening diameter for the requested allowance at these pipe positions.`,
    );
  const tight = Math.min(q.gap, q.body) < 0.125;
  if (tight)
    return status(
      "warn",
      "Very tight nominal fit",
      `${mark}. Only ${inches(Math.min(q.gap, q.body))} between the closest modeled parts.${q.branchFall <= 0.25000001 ? " A branch is at minimum fall." : ""}`,
    );
  if (q.clearance < 1 / 32)
    return status(
      "warn",
      "Check the opening centers",
      `${mark}. Only ${inches(q.clearance)} of radial allowance remains.`,
    );
  return status(
    "good",
    "Nominal fit",
    `${mark}. Checked ${Object.keys(row.r.cuts).length} cuts. Confirm fitting shapes and field dimensions.`,
  );
}
function noHit(t: Trial) {
  const hit = collision(t);
  if (hit)
    return status(
      "bad",
      "Held drop " + hit.side + " hits wood",
      "Physical overlap " +
        inches(-hit.air) +
        ". This is a hard conflict while the pipe and holes are fixed.",
    );
  if (t.s.policy === "both")
    return status(
      "warn",
      t.query.cutoff ? "Search incomplete" : "No fourth option found",
      "Free drops centered, held drops fixed, sampled slopes and A upstream. Other placements remain open.",
    );
  if (t.link?.excluded)
    return status(
      "warn",
      "No straight branch can reach",
      "Three layouts require a straight branch. Test a pair of elbows on each side with the same link.",
    );
  if (t.survey && !t.survey.band)
    return status(
      "warn",
      "Check the reading",
      "No compatible grade in the assumed tee geometry. Recheck the two readings and the terminal.",
    );
  if (t.s.reading?.mode === "literal" && !t.query.cutoff)
    return status(
      "warn",
      "No exact match found",
      "The two exact projections do not yield a route here. Try Middle to account for rounding at the stated tape mark.",
    );
  const conflict = t.query.terminalConflicts[0];
  if (conflict) {
    const partial = conflict.cause === "allowance";
    return status(
      partial ? "warn" : "bad",
      partial
        ? "Allowance short"
        : "Vent " + conflict.side + " restricts this connection",
      partial
        ? "No full allowance is possible at this lean. Other routes may still clear the wood."
        : "A different connection or measured direction may change this result. Pins and vent positions have been kept.",
    );
  }
  if (
    !["combined", "roomier"].includes(t.s.policy) &&
    t.s.policy !== "opposite" &&
    t.proof.physical.excluded &&
    t.proof.physical.jog.reason === "spacing"
  )
    return status(
      "bad",
      "Wyes too close in both patterns",
      "Under the stated assumptions these two layouts cannot fit. Even the best possible spacing falls short of 8″. Other arrangements are still open.",
    );
  if (
    ["combined", "roomier"].includes(t.s.policy) &&
    t.outlet.physical.excluded
  )
    return status(
      "bad",
      "No fit in these three layouts",
      "The two spacing checks and the remaining outlet length exclude these arrangements. Alternative fittings or other branch shapes remain open.",
    );
  switch (t.query.answer) {
    case "cutoff":
      return status(
        "warn",
        "Search incomplete",
        "The budget ran out. Untested settings remain. Raise the probe limit to continue.",
      );
    case "menu-miss":
      return status(
        "warn",
        "No fit found here",
        t.s.pins.length
          ? "No trial matched every held end. The pins remain in place. Another arrangement or grade may still work."
          : "Checked only the listed patterns and settings. Other cuts, grades or fitting combinations may work.",
      );
    case "allowance-blocks-patterns":
      return status(
        "warn",
        "Allowance blocked",
        "At least one drop cannot provide full clearance in these patterns. No checked alternative to display.",
      );
    default:
      return status(
        "bad",
        "Drop blocked at this wall",
        "Under these bore and fall assumptions, the pipe cannot pass one of the walls. Other routes remain untested.",
      );
  }
}
function form(t: Trial) {
  const s = t.s,
    site = s.site;
  const preset = Object.entries(examples).find(([, ex]) =>
    ["A", "B"].every((k) => {
      const side = k as "A" | "B";
      return (
        site[side].x === ex.site[side].x &&
        site[side].diameter === ex.site[side].diameter
      );
    }),
  )?.[0];
  return `<div class="intro"><button class="return" data-back>‹ Back to plan</button><div class="eyebrow"><i></i>Search test · synthetic walls</div>
 <h1>${s.policy === "both" ? "Fourth layout · two pairs" : "What fits here?"}</h1>
 <select aria-label="Challenge" id="preset">${Object.entries(examples)
   .map(
     ([id, v]) =>
       `<option value="${id}" ${preset === id ? "selected" : ""}>${v.name}</option>`,
   )
   .join(
     "",
   )}<option disabled ${!preset ? "selected" : ""}>Custom bores</option></select>
 ${s.pins.length ? `<div class="trialHeld">Holding ${s.pins.map((q) => `<button data-hold="${q.id}" aria-label="Release ${title(q.id)}">${title(q.id)} ×</button>`).join("")}</div>` : ""}
 <details><summary>Opening measurements</summary>
 <form id="measure"><div><b>Wall</b><b>X (in)</b><b>Diameter (in)</b></div>${(["A", "B"] as const).map((side) => `<div><b>${side}</b><input required type="number" name="${side}x" aria-label="${side} center" min="${side === "A" ? 20 : 26}" max="${side === "A" ? 26 : 32}" step=".000001" value="${site[side].x}"/><input required type="number" aria-label="${side} diameter" name="${side}d" min="2.375" max="2.75" step=".000001" value="${site[side].diameter}"/></div>`).join("")}
 <p>Plate and deck are aligned on each wall. Other framing stays fixed.</p><button class="primary">Check these openings</button></form></details>
 ${terminalInputs(t)}
 ${surveyPanel(t)}
 <div class="segments" ${s.reading ? 'hidden style="display:none"' : ""}>${Object.entries(
   policies,
 )
   .filter(
     ([k]) =>
       k !== "both" && k !== "opposite" && k !== "combined" && k !== "roomier",
   )
   .map(
     ([k, v]) =>
       `<button data-policy="${k}" aria-pressed="${k === s.policy}">${v}</button>`,
   )
   .join("")}</div>
 <div class="patternButtons" ${s.reading ? 'hidden style="display:none"' : ""}><button class="reverseBends" data-policy="opposite" aria-pressed="${s.policy === "opposite"}">${s.policy === "opposite" ? "Testing bends on B" : "Try bends on B"}</button><button class="reverseBends" data-policy="combined" aria-pressed="${["combined", "roomier"].includes(s.policy)}">Try all three</button></div>
 <div class="usage"><label>Probe limit <select id="budget">${budgets.map((k) => `<option ${k === s.budget ? "selected" : ""}>${k}</option>`).join("")}</select></label><span>${t.query.tried} tried · ${t.query.fit.length} fit · ${t.query.near.length} near${t.query.cutoff ? " · incomplete" : ""}</span></div></div>`;
}
export function studyPanel(
  el: HTMLElement,
  t: Trial,
  index: number,
  render: (r: Assembly | null) => void,
  update: (n: Trial, i: number) => void,
  back: () => void,
) {
  const row = select(t, index),
    q = row?.choice;
  const n = t.entries.length;
  el.innerHTML =
    form(t) +
    `<div class="labBody">${row ? answer(row) : noHit(t)}
 ${dropPanel(t)}
 ${linkPanel(t)}
 ${otherPlacement(t, index)} ${roomComparison(t, index)}
 ${pinEvidence(t, row?.r)}
 ${!row && !t.link && !t.proof.physical.excluded && t.query.answer === "menu-miss" && t.s.policy !== "slide" && !["combined", "roomier"].includes(t.s.policy) ? '<button class="primary slideBtn" data-policy="slide">Try space inside the holes</button>' : ""}
 ${
   row && q
     ? `<div class="cycle"><button data-step="-1" aria-label="Previous result" ${n < 2 ? "disabled" : ""}>‹</button><span>${index + 1} / ${n} · A ${inches(q.A.grade, 5)} · B ${inches(q.B.grade, 5)} per ft</span><button data-step="1" aria-label="Next result" ${n < 2 ? "disabled" : ""}>›</button></div>
 ${!q.secondCut && q.offsetSide === "B" ? downstream(row) : ""}
 ${terminalOutput(t, row.r)}
 ${row.r.status === "fit" ? pinShelf(row, t.s) : ""}${motion(row, t.s)}${graph(row)}${field(row, t.s)}
 <div class="now"><dl>
 <dt>Lowest branch fall</dt><dd>${inches(q.branchFall, 6)}/ft</dd><dt>Link gap</dt><dd>${inches(q.linkGap)}</dd>
 <dt>Least exposed pipe</dt><dd>${inches(q.gap)}</dd><dt>Radial spare at bores</dt><dd>${inches(q.clearance)}</dd></dl></div>${datumTable(row.r, t.s.pins)}`
     : ""
 }
 ${spacingPanel(t)}
 ${!t.s.reading && t.s.policy !== "both" ? '<details><summary>Try a tape reading</summary><p>Apply the example A arm readings to these openings. Keeps pins and uses all three layouts.</p><button data-measure="add" class="primary">Test 3¼″ run and ⅛″ drop</button></details>' : ""}
 <details><summary>What did search cover?</summary><p>Presets, Free cut, 1/16″ cut and Use room test straight branches and bends on A with centered drops first. Presets tries three fixed connector cuts. Free cut can solve for length after a miss. The 1/16″ grid applies to the offset connector alone. Use room tries off-center pipe positions for the offset pattern after Free cut misses. Try all three solves for pipe positions and connector lengths together in each layout. It chooses one balanced trial per layout and grade pair. It can still miss a cut. Balance socket gaps checks one extra connector length per eligible placement, using the same probe limit. The order stays fixed for comparison. Bends on B checks a third layout separately with centered drops. It tries one connector length per grade pair, favoring a sixteenth-inch mark. The fourth layout tests two bends per wall, centers for free drops, A upstream and a held link. All searches use a limited set of grades. ${t.query.cutoff ? "Budget reached." : "Other routes remain outside this search."}</p>
 <p>96 known positives and 48 additional tight cases were recovered in the extended synthetic test. Of the 48, 37 left under 1/16″ exposed. Field reliability is unmeasured.</p></details>
 </div><footer>Geometry only. Confirm pitch, fitting profiles, installation access and structural requirements.</footer>`;
  render(row?.r ?? null);
  const preset = el.querySelector<HTMLSelectElement>("#preset")!;
  const budget = el.querySelector<HTMLSelectElement>("#budget")!;
  const measure = el.querySelector<HTMLFormElement>("#measure")!;
  const refresh = (s: Partial<Settings>) => update(solve({ ...t.s, ...s }), 0);
  surveyHandler(el, t, (reading) => refresh({ reading, policy: "roomier" }));
  preset.onchange = () =>
    refresh({
      site: {
        ...examples[preset.value as keyof typeof examples].site,
        vents: t.s.site.vents,
      },
    });
  budget.onchange = () => refresh({ budget: Number(budget.value) });
  measure.onsubmit = (e) => {
    e.preventDefault();
    const f = new FormData(measure);
    refresh({
      site: {
        vents: t.s.site.vents,
        A: { x: Number(f.get("Ax")), diameter: Number(f.get("Ad")) },
        B: { x: Number(f.get("Bx")), diameter: Number(f.get("Bd")) },
      },
    });
  };
  const ventForm = el.querySelector<HTMLFormElement>(".axisInputs")!;
  const set = (A: number | null, B: number | null) =>
    refresh({
      site: {
        ...t.s.site,
        vents: A === null && B === null ? undefined : { A, B },
      },
    });
  ventForm.onsubmit = (e) => {
    e.preventDefault();
    const f = new FormData(ventForm);
    const value = (k: string) => (f.get(k) === "" ? null : Number(f.get(k)));
    set(value("A"), value("B"));
  };
  el.onclick = (e) => {
    const btn = (e.target as Element).closest("button");
    if (!btn) return;
    const d = btn.dataset;
    if (d.back !== undefined) back();
    if (d.lean === "free") set(null, null);
    if (d.lean === "plumb") set(0, t.s.site.vents?.B ?? null);
    if (d.lean === "measured") set(0.39, 0.42);
    if (d.link) refresh({ useLink: d.link === "on", policy: "roomier" });
    if (d.bore)
      refresh({
        site: { ...t.s.site, B: { ...t.s.site.B, x: 26.375 + Number(d.bore) } },
      });
    if (d.pattern) refresh({ policy: d.pattern as Policy, useLink: true });
    if (d.balance)
      update(solve({ ...t.s, policy: d.balance as Policy }), index);
    if (d.policy) refresh({ policy: d.policy as Policy });
    if (d.error) update({ ...t, s: { ...t.s, error: Number(d.error) } }, index);
    if (d.go) update(t, Number(d.go));
    if (d.step) update(t, (index + n + Number(d.step)) % n);
  };
}

function motion(row: Picked, s: Settings) {
  if (s.policy !== "slide" && !["combined", "roomier"].includes(s.policy))
    return "";
  const q = row.choice;
  const shift = (k: "A" | "B") => q[k].x - s.site[k].x;
  if (!shift("A") && !shift("B"))
    return "<p>The centered search already returned this route.</p>";
  // Axial projection along the 1:48 main per unit of change in drop X.
  const gain = (k: "A" | "B") =>
    (shift(k) * Math.sqrt(2305)) / (48 + q[k].grade / 12);
  const centered = q.linkGap + gain("A") - gain("B");
  const render = (k: "A" | "B", y: number) => {
    const d = shift(k),
      scale = 740;
    const half = (strict: boolean) =>
      scale * Math.max(0, radius(s.site[k].diameter, q[k].grade, strict));
    const band = (strict: boolean) =>
      `<rect x="${138 - half(strict)}" y="-6" width="${2 * half(strict)}" height="12" rx="3" fill="${strict ? "#168879" : "#ffc57b"}"/>`;
    return `<g transform="translate(0 ${y})">
   <text x="4" y="4" font-weight="650">${k}</text>
   ${band(false)}${band(true)}
   <path d="M138 -11v22" stroke="#263e4a" stroke-dasharray="3 2"/>
   <circle cx="${138 + d * scale}" r="5" stroke="#152c35" fill="#fff" stroke-width="2.5"/>
   <text x="337" y="4" text-anchor="end">${d > 0 ? "+" : d < 0 ? "−" : ""}${inches(Math.abs(d), 4)}</text></g>`;
  };
  return `<div class="slideBox"><h2>Inside the same holes <small>Shift in X</small></h2>
 <svg class="interval" viewBox="0 0 340 66" role="img" aria-label="Shift from center for A ${inches(shift("A"))}, B ${inches(shift("B"))}" font-size="13" fill="#25434c">${render("A", 17)}${render("B", 49)}</svg>
 <div class="boreKey"><span>With allowance</span><span>Clears wood only</span></div>
 <p>At this cut and these grades, centering both pipes would leave ${inches(Math.abs(centered), 4)} of ${centered < 0 ? "overlap" : "gap"} between the wyes. Moving the pipe axes leaves ${inches(q.linkGap, 4)} clear.</p>
 <div class="locate">${(["A", "B"] as const).map((k) => `<button data-inspect="${k}.drop">Drop ${k} · X ${inches(q[k].x, 4)}</button>`).join("")}</div></div>`;
}

function pinShelf(row: Picked, s: Settings) {
  return `<details class="shelf"><summary>Pin a pipe and solve the rest</summary><p>Freeze both ends in this test. Unpinned pipes can change. Export to keep this trial.</p>
 <div class="pinGrid">${(Object.keys(row.r.cuts) as TubeId[])
   .map((id) => {
     const held = s.pins.some((q) => q.id === id);
     return `<button data-inspect="${id}">${title(id)}</button><span>${inches(row.r.cuts[id]!.cut, 3)}</span><button data-hold="${id}" aria-pressed="${held}">${held ? "Release" : "Pin"}</button>`;
   })
   .join("")}</div></details>`;
}

function downstream(row: Picked) {
  const r = row.r;
  const d = r.B.model.centers.J.distanceTo(r.B.model.offset!.original);
  return `<div class="slideBox"><h2>Move the second wye <small>Downstream</small></h2>
  <p>Two elbows on B shift its wye ${inches(d, 4)} along the main. The outlet limits how far the wye can go.</p>
  <div class="locate"><button data-inspect="bridge">Link gap · ${inches(r.main.gap, 4)}</button><button data-inspect="outlet">Exit gap · ${inches(r.main.outlet.gap, 4)}</button></div></div>`;
}

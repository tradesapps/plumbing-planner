import { dropStatus } from "./drop-panel";
import { exclusionCard } from "./link-panel";
import { outletTable, combinedEmpty } from "./outlet-panel";
import { blockedVent } from "./terminal-panel";
import type { Coverage, Envelope } from "./spacing";
import type { Trial } from "./trial";

const rows: [Envelope, string][] = [
  ["centered", "Centered"],
  ["reserve", "Inside holes"],
  ["physical", "Wood only"],
];
const print = (n: number | null) =>
  n === null ? "No grade" : (Math.ceil(n / 100) / 1e4).toFixed(4) + "″";
const blurb = (p: Coverage) =>
  p.physical.excluded
    ? "Straight branches and bends on A fail even without the extra ⅛″ of opening diameter. Other layouts remain open."
    : p.reserve.excluded
      ? "No placement in these two patterns keeps the requested allowance. A wood-clear route would be an exception."
      : p.centered.excluded
        ? "Neither pattern meets the allowance with centered drops. There may be room to shift the pipes."
        : "The spacing check leaves a possibility open. Search can miss a route even after trying every preset.";

export function spacingPanel(t: Trial) {
  const p = t.proof;
  return (
    outletTable(t) +
    `<details class="proofCard" ${!t.entries.length ? "open" : ""}>
 <summary>${t.s.policy === "opposite" || ["combined", "roomier"].includes(t.s.policy) ? "Compare straight and bends on A" : p.physical.excluded ? "Both patterns ruled out" : p.reserve.excluded ? "Full allowance ruled out" : p.centered.excluded ? "Centered fit ruled out" : "What the spacing check covers"}</summary>
 <p>${blurb(p)}</p>
 <table><caption>Upper bounds on wye spacing · need 8″</caption>
 <thead><tr><th>Drop position</th><th>Direct</th><th>Bends on A</th></tr></thead>
 <tbody>${rows.map(([key, name]) => `<tr><th>${name}</th>${(["direct", "jog"] as const).map((k) => `<td class="${p[key][k].excluded ? "excluded" : ""}">${print(p[key][k].upperMicros)}</td>`).join("")}</tr>`).join("")}</tbody></table>
 <p>Centered and Inside holes include the extra ⅛″ diameter. Wood only uses the pipe OD. Values below 8″ exclude the pattern. A larger bound cannot establish a fit. No grade means a drop cannot clear at the required fall.</p>
 <p>This table excludes bends on B from its scope. Continuous from ¼ to ½″/ft, both wye orders and all socket-compatible offset lengths. The connector runs at ⅜″/ft. Bounds ignore fixed vent directions and pins and use nominal catalog dimensions. Other fittings, grades and field conditions remain open.</p>
 </details>`
  );
}

export function emptyChart(t: Trial) {
  const conflict = dropStatus(t);
  if (conflict) return conflict;
  if (t.s.policy === "both")
    return "<article><small>FOURTH LAYOUT</small><strong>No checked route here</strong><p>Only the chosen grades and centered free drops with A upstream were considered.</p></article>";
  if (t.link?.excluded) return exclusionCard(t, true);
  const p = t.proof;
  if (t.survey && !t.survey.band)
    return "<article><small>ARM A</small><strong>Recheck the reading</strong><p>No grade matches both readings at these marks with the assumed start and tee.</p></article>";
  if (t.s.reading?.mode === "literal" && !t.query.cutoff)
    return "<article><small>ARM A · EXACT PROJECTIONS</small><strong>No exact match found</strong><p>Try Middle to include rounding. The current search leaves other fitting arrangements open.</p></article>";
  if (t.query.terminalConflicts.length) return blockedVent(t);
  if (["combined", "roomier"].includes(t.s.policy)) return combinedEmpty(t);
  if (t.s.policy === "opposite")
    return `<article><small>TWO BENDS ON B</small><strong>${t.query.cutoff ? "Search incomplete" : "No route to display"}</strong><p>No result for this selection of grades and cuts with centered drops. Other settings and layouts remain open.</p></article>`;
  const scope = p.physical.excluded
    ? "physical"
    : p.reserve.excluded
      ? "reserve"
      : p.centered.excluded
        ? "centered"
        : null;
  if (
    !scope ||
    p[scope].direct.upperMicros === null ||
    p[scope].jog.upperMicros === null
  ) {
    return `<article><small>NO ASSEMBLY SHOWN</small><strong>${p.physical.excluded ? "Drop blocked" : p.reserve.excluded ? "Allowance blocked" : t.query.cutoff ? "Search incomplete" : "No witness found"}</strong><p>${blurb(p)}</p></article>`;
  }
  const d = p[scope].direct.upperMicros!,
    o = p[scope].jog.upperMicros!;
  function bar(y: number, n: number, label: string) {
    const right = 24 + (390 * n) / 8e6;
    return `<g transform="translate(0 ${y})"><text x="24" y="-14">${label}</text><text x="414" y="-14" text-anchor="end">≤ ${print(n)}</text><rect x="24" width="390" height="14" rx="4" fill="#425866"/><rect x="24" width="${Math.max(0, right - 24)}" height="14" rx="4" fill="#efbc78"/></g>`;
  }
  return `<article><small>WYE SPACING · TWO PATTERNS</small><strong>${scope === "physical" ? "Too close together" : scope === "reserve" ? "Too tight for the allowance" : "Centering prevents a fit"}</strong>
 <svg viewBox="0 0 468 184" width="468" height="184" role="img" aria-label="Both spacing bounds below 8 inches" font-size="16" fill="#f7fbff">
 ${bar(48, d, "Straight branches")}${bar(113, o, "Two bends on A")}
 <path d="M414 24V142" stroke="#a3f6e3" stroke-width="2" stroke-dasharray="4 3"/>
 <text x="414" y="167" fill="#a3f6e3" text-anchor="end">8″ required</text>
 </svg>
 <p>${blurb(p)}</p><span>Upper bounds over continuous grades · catalog geometry</span>
 <button id="tryB">Try bends on B →</button>
 </article>`;
}

import type { BenchResult } from "./bench";
const messages = {
  "full-compatible": [
    "Full depth is consistent",
    "Both nominal ¾″ seats can explain these readings. The measurements alone do not prove that either joint reached its stop.",
  ],
  "seating-compatible": [
    "Seating could explain the difference",
    "One gap fits both outlet measurements with less than 1½″ hidden. Check each seat independently before drawing conclusions about the elbows.",
  ],
  "geometry-mismatch": [
    "Seating alone can’t explain both distances",
    "No single gap fits B, C and D together. Check the open faces for parallelism, then recheck the centerlines, part numbers and readings.",
  ],
  "depth-mismatch": [
    "Check the socket depths",
    "The outlet readings fit the visible gap, but the cut and seat readings cannot match it with 0–¾″ hidden at each end. Recheck the cut, witness marks and actual socket depths.",
  ],
  "readings-conflict": [
    "Recheck the cut and visible gap",
    "The gap plus the recorded insertions cannot equal the cut, even with the stated reading error. Check units, face locations and any individual seat marks.",
  ],
};
export function format(n: number) {
  return (
    (Math.abs(n) > 0 && Math.abs(n) < 0.0005
      ? n.toPrecision(3)
      : Number(n.toFixed(3))) + "″"
  );
}
export const signed = (n: number) =>
  Math.abs(n) < 1e-10 ? "0″" : (n > 0 ? "+" : "−") + format(Math.abs(n));
export function span(r: [number, number] | null) {
  if (!r) return "None";
  if (Math.abs(r[1] - r[0]) < 1e-10) return format(r[0]);
  return r.map((n) => Number(n.toFixed(5)) + "″").join(" to ");
}
export function benchReport(r: BenchResult) {
  const { record: t, intervals: i } = r;
  const [headline, explanation] = messages[r.outcome];
  const dry = t.condition === "dry";
  const mismatch = i.seatGap && !r.conditionCompatible;
  const title = mismatch
    ? dry
      ? "Recheck the dry fit"
      : "Recheck the assembled pair"
    : dry && r.conditionCompatible
      ? "Dry seating could explain the readings"
      : headline;
  const detail = mismatch
    ? dry
      ? "The geometry can fit, but the readings do not agree with both dry insertions at ⅜–½″. Check each seat and the fit condition."
      : "The geometry can fit with less insertion, but the readings disagree with both nominal stops. Recheck the parts and marks."
    : dry && r.conditionCompatible
      ? "One gap fits both distances with ⅜–½″ hidden at each end. This does not prove either individual depth."
      : explanation;
  const row = (
    label: string,
    x: { offset: number; advance: number } | null,
    delta = false,
  ) => {
    const fmt = delta ? signed : format;
    return (
      '<tr><th scope="row">' +
      label +
      "</th>" +
      (x
        ? "<td>" + fmt(x.offset) + "</td><td>" + fmt(x.advance) + "</td>"
        : '<td colspan="2">Faces overlap</td>') +
      "</tr>"
    );
  };
  const gaps = [
    ["Visible gap", i.gap],
    ["From offset", i.fromOffset],
    ["From advance", i.fromAdvance],
    ["Both dry · ⅜–½″ each", i.dryGap],
    ["All readings · up to ¾″ per seat", i.seatGap],
    ["All readings · both fully seated", i.fullGap],
  ] as const;
  return `<div class="verdict ${r.conditionCompatible ? "" : "warn"}">
  <h2>${title}</h2><p>${detail}</p></div>
  <dl class="totals"><div><dt>Hidden · A − B</dt><dd>${format(r.insertionSum)}</dd></div>
  <div><dt>At full depth</dt><dd>1.5″</dd></div>
  <div><dt>Difference</dt><dd>${signed(r.insertionSum - 2 * r.socket)}</dd></div></dl>
  <table><caption>Outlet comparison</caption><thead><tr><th scope="col">Prediction</th><th scope="col">C · Offset</th><th scope="col">D · Advance</th></tr></thead>
  <tbody>${row("Reading", t)}${row("Full depth", r.nominal)}${row("Δ vs full", r.fromNominal, true)}${row("Using gap B", r.observedGap)}${row("Δ vs gap", r.fromObservedGap, true)}</tbody></table>
  <p class="hint">Δ = reading minus prediction. Full-depth gap ${format(r.nominalGap)}. ${r.nominal ? "" : "The nominal sockets overlap at this cut."}</p>
  <details id="ranges"><summary>Which gaps fit the readings?</summary><p>Each reading can vary by ±${format(t.error)}. A single gap must satisfy every interval. Negative values cannot be physical gaps.</p>
  <dl class="ranges">${gaps.map(([name, bounds]) => "<div><dt>" + name + "</dt><dd>" + span(bounds) + "</dd></div>").join("")}</dl>
  <p>Assumes two identical ${r.angle}° bends, parallel open ends and ${format(r.faceLeg)} from the theoretical corner to each hub face. The test uses unrounded numbers.</p></details>`;
}

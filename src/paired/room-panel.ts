import type { Trial } from "./trial";

const fmt = (n: number) => n.toFixed(5) + "″";
export function roomComparison(t: Trial, index: number) {
  const current = t.entries[index];
  if (!current || !["combined", "roomier"].includes(t.s.policy)) return "";
  const adjustment = t.query.adjustments[index];
  if (!adjustment)
    return `<button class="reverseBends" data-balance="roomier">Balance socket gaps <span>Keep drops and grades</span></button>`;
  const { prior, result } = adjustment;
  const reasons = {
    direct: "This route has no elbow connector to adjust.",
    limited: "The length window leaves no more exposed pipe at this placement.",
    budget: "No probe left for this comparison. Increase the limit.",
    pin: "Changing this connector would move a held end.",
    rejected:
      "The alternative did not improve the gap while preserving all the checks.",
    improved:
      "Same drops, grades and fittings. The connector, nearby cuts and wye location can change.",
  };
  const maximum = Math.max(prior.gap, current.gap, 0.0625);
  const bar = (name: string, n: number, y: number, color: string) =>
    `<g transform="translate(0 ${y})"><text x="2" y="4">${name}</text><rect x="64" y="-5" width="185" height="10" rx="3" fill="#e0e7e7"/><rect x="64" y="-5" width="${(185 * n) / maximum}" height="10" rx="3" fill="${color}"/><text x="337" y="4" text-anchor="end">${fmt(n)}</text></g>`;
  return `<section class="balanceCard">
 <h2>Least exposed pipe <small>${result === "improved" ? "Balanced" : "Original kept"}</small></h2>
 ${
   result === "improved"
     ? `<svg viewBox="0 0 340 60" class="interval" role="img" aria-label="Smallest exposed length from ${fmt(prior.gap)} to ${fmt(current.gap)}" fill="#23434c" font-size="12">${bar("Before", prior.gap, 15, "#b18043")}${bar("Now", current.gap, 43, "#007d6c")}</svg>
 <p>${current.offsetSide} connector · ${fmt(prior.cut)} → <b>${fmt(current.cut)}</b></p>`
     : ""
 }
 <p>${reasons[result]}</p>
 <button class="reverseBends" data-balance="combined">Show original cuts <span>Same placement</span></button>
 </section>`;
}

// Never reorder results. Surface an alternative that keeps the same site, pins
// and clearance class while improving both tight lengths.
export function easier(t: Trial, index: number) {
  const first = t.entries[index];
  if (
    !first ||
    first.status !== "fit" ||
    Math.min(first.gap, first.body) >= 1 / 16
  )
    return -1;
  let pick = -1,
    score = 0;
  for (const [i, q] of t.entries.entries()) {
    if (
      q.status !== "fit" ||
      q.clearance + 1e-9 < first.clearance ||
      q.body + 1e-9 < first.body ||
      q.gap + 1e-9 < first.gap
    )
      continue;
    const room = Math.min(q.body, q.gap);
    if (room >= 1 / 8 && room > score + 1e-9) {
      pick = i;
      score = room;
    }
  }
  return pick;
}
export function otherPlacement(t: Trial, index: number) {
  if (t.s.policy !== "roomier") return "";
  const alt = easier(t, index);
  const back = alt < 0 && easier(t, 0) === index;
  if (alt < 0 && !back) return "";
  const i = back ? 0 : alt;
  const q = t.entries[i],
    current = t.entries[index];
  const bends = q.cut ? "Bends on " + q.offsetSide : "Straight branches";
  const changes = ["A", "B"].flatMap((side) => {
    const k = side as "A" | "B",
      a = current[k],
      b = q[k];
    return [
      Math.abs(b.grade - a.grade) > 1e-9
        ? k + " fall " + b.grade.toFixed(4) + "″/ft"
        : "",
      Math.abs(b.x - a.x) > 1e-9
        ? k + " drop " + (b.x > a.x ? "+" : "") + fmt(b.x - a.x)
        : "",
    ].filter(Boolean);
  });
  return `<div class="balanceCard"><button class="reverseBends" data-go="${i}">${back ? "Return to first choice" : "See roomier option"} <span>#${i + 1} · ${bends}</span></button>
 <p>Least exposed ${fmt(q.gap)} · body gap ${fmt(q.body)}. ${changes.join(" · ")}${changes.length ? "." : ""} Same openings${t.s.pins.length ? " and pins" : ""}.</p></div>`;
}

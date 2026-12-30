import { dropLine } from "./double";
import { errors, type Trial } from "./trial";
import type { Side } from "./assembly";

export function fixedMargins(t: Trial, side: Side) {
  const fixed = dropLine(t.s.pins, side);
  if (!fixed) return null;
  const { x, lean } = fixed;
  const w = t.s.site[side],
    h = Math.hypot(1, lean);
  const offset = x - w.x;

  const radius = w.diameter / 2;
  const wood = radius - 1.1875 * h - 1.125 * Math.abs(lean);
  const extra = radius - 1.25 * h - 1.125 * Math.abs(lean);
  return {
    side,
    x,
    offset,
    wood,
    extra,
    air: wood - Math.abs(offset),
    spare: extra - Math.abs(offset),
    lean,
  };
}
const fmt = (v: number) => Math.abs(v).toFixed(5) + "″";
export function collision(t: Trial) {
  return (["A", "B"] as const)
    .flatMap((k) => fixedMargins(t, k) ?? [])
    .find((q) => q.air < -1e-9);
}
type Fixed = NonNullable<ReturnType<typeof fixedMargins>>;

// Only the common X coordinate of the cylinder bores varies. The best
// case stops at the pipe center even if the error spans the centerline.
export function dropRange(q: Fixed, error: number) {
  const far = Math.abs(q.offset) + error;
  const near = Math.max(0, Math.abs(q.offset) - error);
  const worst = q.wood - far,
    best = q.wood - near;
  const state =
    best < -1e-9
      ? "overlap"
      : worst < -1e-9
        ? "uncertain"
        : q.extra >= far - 1e-9
          ? "full"
          : "wood-clear";
  return { worst, best, state };
}
function uncertainty(q: Fixed, error: number) {
  const { state, worst, best } = dropRange(q, error);
  if (!error) return "Exact center assumed. No measurement range.";
  if (state === "overlap")
    return `Overlap remains at least ${fmt(best)} across this entire range.`;
  if (state === "uncertain")
    return `Remeasure this center. The pipe could overlap wood by ${fmt(worst)} or clear it by ${fmt(best)}.`;
  if (state === "full") return `The full allowance holds across this range.`;
  return `At least ${fmt(worst)} clear of wood. The full allowance ${q.extra < Math.max(0, Math.abs(q.offset) - error) - 1e-9 ? "is short throughout" : "depends on the reading"}.`;
}

// Detail of the near edge alone. Positive margin is to the right of
// the vertical wood edge, mirroring the view for a right-side clash.
function section(q: Fixed, error: number) {
  const side = q.offset > 0 ? 1 : -1;
  const lower = side * q.lean <= 0;
  const slope = side * q.lean * 1.125;
  const top = q.air + Math.abs(slope) - slope,
    bottom = q.air + Math.abs(slope) + slope;
  const scale = 124 / Math.max(0.105, Math.abs(top), Math.abs(bottom), error);
  const x = (d: number) => 214 + scale * d;
  const path = `M${x(top)} 30 L${x(bottom)} 156 H440 V30 Z`;
  return `<svg viewBox="0 0 448 189" role="img" aria-label="Enlarged section of the ${side === 1 ? "right" : "left"} bore edge. Maximum overlap at the ${lower ? "bottom" : "top"} face." font-size="13" fill="#d6e3e7">
    <text x="8" y="18">${side === 1 ? "Right" : "Left"} edge · width enlarged</text>
    <path d="M6 30H214V156H6Z" fill="#d6ad78"/>
    <path d="M6 114h208" stroke="#775a39" stroke-width="1.5"/>
    <g fill="#253847" text-anchor="start"><text x="15" y="78">Plate</text><text x="15" y="140">Deck</text></g>
    <path d="${path}" fill="#81d8ca"/>
    <clipPath id="timberFace"><rect x="6" y="30" width="208" height="126"/></clipPath>
    <path d="${path}" clip-path="url(#timberFace)" fill="#ff7766"/>
    <text x="390" y="98" fill="#193443" font-weight="600">Pipe</text>
    <path d="M214 25v136" stroke="#fff" stroke-dasharray="3 3"/>
    <circle cx="${x(q.air)}" cy="${lower ? 156 : 30}" r="5" stroke="#fff" stroke-width="2" fill="#dd5544"/>
    <text x="8" y="180">${lower ? "Deck underside" : "Top of plate"} · ${fmt(q.air)} overlap</text>
    <text x="440" y="180" text-anchor="end">${error ? "Center ±" + fmt(error) : "Exact center"}</text>
  </svg>`;
}
export function dropStatus(t: Trial) {
  const q = collision(t);
  if (!q) return "";
  return `<article class="dropHit"><small>HELD DROP ${q.side} · PLATE AND SUBFLOOR</small><strong>Pipe enters wood by ${fmt(q.air)}</strong>${section(q, t.s.error)}<p>${uncertainty(q, t.s.error)}</p><span>With these exact holes, changing downstream fittings cannot clear the held pipe.</span></article>`;
}
export function dropPanel(t: Trial) {
  return (["A", "B"] as const)
    .map((k) => {
      const q = fixedMargins(t, k);
      if (!q) return "";
      const { wood, extra, offset, spare, air } = q;
      const limit = Math.max(
        0.115,
        Math.abs(offset) * 1.08,
        Math.abs(wood) * 1.1,
      );
      const scale = 148 / limit;
      const x = (v: number) => 170 + scale * v;
      const draw = (n: number, color: string) =>
        n <= 0
          ? ""
          : `<rect x="${x(-n)}" y="35" width="${2 * n * scale}" height="15" fill="${color}"/>`;
      const presets = [
        [1 / 64, "1/64″"],
        [1 / 32, "1/32″"],
        [3 / 32, "3/32″"],
      ] as const;
      const demo =
        k === "B" &&
        Math.abs(q.x - 26.375) < 1e-9 &&
        t.s.site.B.diameter === 2.625 &&
        presets.some(([n]) => Math.abs(n + offset) < 1e-9);
      return `<section class="fixedDrop">
 <h2>Held drop ${k} <small>X ${q.x.toFixed(5)}″</small></h2>
 ${
   demo
     ? `<p>Compare three hole centers to the right of the fixed pipe. Each button changes only wall B’s two aligned holes.</p>
 <div class="segments">${presets.map(([n, label]) => `<button data-bore="${n}" aria-pressed="${Math.abs(offset + n) < 1e-9}">${label}</button>`).join("")}</div>`
     : ""
 }
 <svg viewBox="0 0 340 85" class="interval" font-size="12" fill="#21414b" role="img" aria-label="Pipe axis relative to center of bore. Teal keeps clearance. Gold clears wood only. Red hits wood.">
 <rect x="22" y="35" width="296" height="15" rx="4" fill="#ce7361"/>
 ${draw(wood, "#e8b05b")}${draw(extra, "#088473")}
 <path d="M170 29v28" stroke="#d7e6e8" stroke-dasharray="3 2" stroke-width="2"/>
 <path d="M${x(offset)} 27v27m-5 -31h10l-5 5z" stroke="#18303c" stroke-width="2" fill="#18303c"/>
 <text x="170" y="14" text-anchor="middle">${fmt(offset)} ${offset < 0 ? "left of center" : offset > 0 ? "right of center" : "from center"}</text>
 <text x="22" y="73">−${fmt(limit)}</text><text x="170" y="73" text-anchor="middle">Bore center</text><text x="318" y="73" text-anchor="end">+${fmt(limit)}</text></svg>
 <p><b>${air < -1e-9 ? "Wood contact" : spare < -1e-9 ? "Allowance short" : "Allowance met"}</b> · ${fmt(air)} ${air < -1e-9 ? "into wood" : "clear of wood"}. ${fmt(spare)} radial ${spare < -1e-9 ? "shortfall" : "spare"}.</p>
 ${
   !t.entries.length && k === collision(t)?.side
     ? `<h2>Center error <small>X direction only</small></h2>
 <div class="segments">${errors.map((e, i) => `<button aria-pressed="${e === t.s.error}" data-error="${e}">${["None", "±1/64″", "±1/32″", "±1/16″"][i]}</button>`).join("")}</div>`
     : ""
 }
 <p class="reading">±${fmt(t.s.error)} in X · ${uncertainty(q, t.s.error)}</p>
 <details><summary>What the colors mean</summary><p>Teal keeps the extra ⅛″ of diameter. Gold clears wood only. Red hits wood. This enlarged scale shows axis position at the middle of the two bores, allowing for the lean and pipe radius at both outside faces. Other parts are checked separately.</p></details></section>`;
    })
    .join("");
}

import { type Reverse, type WallEntry, reverse, checkReverse } from "./reverse";

// With the upstream assembly fixed, the main at grade determines the
// depth required at the second virtual corner. Extra travel in each
// direction costs its own fall less the projection onto the main and
// the reduction in the diagonal. Their weighted sum must stay fixed.
export function coupling(h: Reverse) {
  const grade = h.r.section.grade / 12;
  const hand = Math.sign(h.r.main.x - h.shower.x);
  const extra = (h.q.sd - grade * h.q.bz) / h.q.bx;
  const cost = (dir: Reverse["b"]) =>
    -dir.y - grade * dir.z - extra * hand * dir.x;
  const ratio = cost(h.b) / cost(h.w);
  const rearRate = -h.w.z * ratio + h.b.z;
  if (!(ratio > 0 && rearRate > 0)) throw Error("Unsupported sweep pair");
  const tailAt = (span: number) =>
    h.choice.tail + ratio * (h.choice.span - span);
  // Any small excess on the increment cancels by returning the original
  // dimensions at the original span.
  const maxSpan = Math.min(10, h.choice.span + (h.choice.tail - 1.5) / ratio);
  const need = 1.5 - h.far.z;
  return { ratio, rearRate, tailAt, maxSpan, need };
}
export function heldRange(h: Reverse, behind: number) {
  const c = coupling(h);
  const minSpan = Math.max(8, h.choice.span + (c.need - behind) / c.rearRate);
  const short = Math.max(
    0,
    c.need + (h.choice.span - c.maxSpan) * c.rearRate - behind,
  );
  return { ...c, minSpan, short };
}
export function heldTurn(
  h: Reverse,
  span: number,
  behind: number,
  entry: WallEntry = "angled",
  fraction = h.settings.fraction,
  header = h.settings.header,
) {
  const { tailAt, maxSpan } = coupling(h);
  if (!(span >= 8 && span <= maxSpan)) throw Error("Cut outside linked range");
  const tail = Math.max(1.5, tailAt(span));
  const trial = reverse(
    h.r,
    { ...h.settings, header, fraction },
    h.low,
    { ...h.choice, span, tail },
    h,
  );
  return checkReverse(trial, entry, behind);
}
// Try 1/16 inch cuts in order of smallest change. The tee cut is solved
// continuously, not rounded. Include the original unrounded setting.
export function recoverHeld(
  h: Reverse,
  current: number,
  behind: number,
  entry: WallEntry,
  fraction: number,
  header: boolean,
) {
  const range = heldRange(h, behind);
  const spans = [
    ...new Set([
      ...Array.from({ length: 33 }, (_, i) => 8 + i / 16),
      h.choice.span,
      range.maxSpan,
    ]),
  ]
    .filter((q) => q <= range.maxSpan)
    .sort((a, b) => Math.abs(a - current) - Math.abs(b - current));
  for (const span of spans) {
    const trial = heldTurn(h, span, behind, entry, fraction, header);
    if (!trial.fails.length) return trial;
  }
  return null;
}

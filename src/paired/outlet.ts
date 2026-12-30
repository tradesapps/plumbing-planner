import { Interval as I } from "./interval";
import type { PairSite } from "./search";
import type { Coverage, Envelope } from "./spacing";

const f = I.fraction;
const one = f(1),
  span = f(48),
  total = f(2305).sqrt(),
  factor = total.div(span);
const c = f(1, 2).sqrt(),
  h = one.div(f(1025).sqrt());
const required = f(83, 8); // 8 for two wyes + .875 downstream takeoff + 1.5 socket

// Exact measured in-plane leans fix the grades. This bound does not need
// to optimize the split of the two outer legs or enumerate any cut lengths.
function locate(w: PairSite["A"], grade: number, mode: Envelope) {
  const g = I.decimal(grade).div(f(12)),
    k = one.add(g.mul(g));
  const r = I.decimal(w.diameter)
    .sub(k.sqrt().mul(mode === "physical" ? f(19, 8) : f(5, 2)))
    .div(f(2))
    .sub(f(9, 8).mul(g));
  if (r.hi < 0n) return null;
  const x = I.decimal(w.x).extend(mode === "centered" ? 0n : r.hi);
  const u = c.mul(total).div(span.add(g)),
    v = one.sub(k.mul(u).mul(u)).sqrt();
  const d = k.mul(u).div(v),
    scale = total.div(span.add(g));
  const station = x
    .add(d.mul(f(16)))
    .sub(f(43, 8).mul(g))
    .mul(scale);
  // The B outer vector points along (u,−gu,−v), with the opposite
  // transverse sign to A. Both turns use the positive bearing change.
  const y = g.mul(u),
    p = one.sub(y.mul(y));
  const t = c.sub(h.mul(y)).div(p);
  const a = one.sub(h.mul(h)).div(p).sub(t.mul(t)).sqrt();
  const wx = t.mul(u).add(a.mul(v)),
    wz = a.mul(u).sub(t.mul(v));
  const downstream = d.mul(wz).add(wx).add(g.mul(h)).mul(scale);
  return { station, downstream };
}
export function outletBound(site: PairSite, mode: Envelope) {
  const ga = site.vents?.A,
    gb = site.vents?.B;
  if (
    ga == null ||
    gb == null ||
    Math.min(ga, gb) < 0.25 ||
    Math.max(ga, gb) > 0.5
  )
    return null;
  const a = locate(site.A, ga, mode),
    b = locate(site.B, gb, mode);
  if (!a || !b)
    return { excluded: true, upperMicros: null, reason: "opening" as const };
  if (b.downstream.lo <= 0n) return null;
  // Minimum possible B station uses M=4.5 before any exposed connector.
  // First prove that B cannot precede A. Then only the remaining length
  // after A needs bounding. Even a completely free B still consumes 10⅜.
  const order = b.station.add(b.downstream.mul(f(9, 2))).sub(a.station);
  if (order.lo <= 0n) return null;
  const remaining = f(52).mul(factor).sub(a.station);
  const upperMicros = remaining.upperMicros;
  return {
    excluded: upperMicros < required.lowerMicros,
    upperMicros,
    reason: "outlet" as const,
  };
}

export function outletCover(site: PairSite, spacing: Coverage) {
  const check = (mode: Envelope) => {
    const b = outletBound(site, mode);
    return { b, excluded: !!b?.excluded && spacing[mode].excluded };
  };
  return {
    requiredMicros: required.lowerMicros,
    centered: check("centered"),
    reserve: check("reserve"),
    physical: check("physical"),
  };
}
export type OutletCover = ReturnType<typeof outletCover>;

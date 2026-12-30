import { Interval as I } from "./interval";
import type { PairSite } from "./search";

const f = I.fraction;
const one = f(1),
  run = f(48),
  width = f(16),
  mainLength = f(2305).sqrt();
const factor = mainLength.div(run),
  cos45 = f(1, 2).sqrt();
const pitch = one.div(f(1025).sqrt()); // 3/8 per foot
const cache = new Map<number, ReturnType<typeof band>[]>();

// Bound the main-axis station of each wye independently. In the direct
// layout, the branch advances 16 vx/vz. In the jog it advances another
// M*(wx-wz*vx/vz), where M is the distance between the two 45 centers.
// The drop axis leans g inches per inch of vertical travel.
function band(i: number, n: number) {
  const G = f(n + i, 4 * n).hull(f(n + i + 1, 4 * n));
  const g = G.div(f(12)),
    k = one.add(g.mul(g));
  const vx = mainLength.mul(cos45).div(run.add(g));
  const vz = one.sub(k.mul(vx).mul(vx)).sqrt();
  const vy = g.mul(vx); // magnitude of the downward component
  if (vy.mul(mainLength).hi < one.lo) return null; // branch would fall too slowly
  const projection = vx.div(vz);
  const denom = one.add(g.div(run));
  const shift = k.mul(width).mul(projection).sub(f(43, 8).mul(g));
  const horizontal = one.sub(vy.mul(vy));
  const t = cos45.sub(pitch.mul(vy)).div(horizontal);
  const a = one.sub(pitch.mul(pitch)).div(horizontal).sub(t.mul(t)).sqrt();
  const wx = t.mul(vx).sub(a.mul(vz)),
    wz = t.mul(vz).add(a.mul(vx));
  const gain = k.mul(projection).mul(wz).sub(wx).sub(g.mul(pitch));
  // Sum of both outer legs needs 13.875 in. This allows any split
  // satisfying the sockets and ignores nonessential restrictions.
  const maxM = width.sub(f(111, 8).mul(vz)).div(wz);
  const minM = f(9, 2); // 2*1.5 center-to-stop + 2*.75 socket
  const move = maxM.hi < minM.lo ? null : gain.mul(new I(minM.lo, maxM.hi));
  return { g, k: k.sqrt(), shift, denom, move };
}

export type Envelope = "centered" | "reserve" | "physical";
export type Resolution = 16 | 64 | 256 | 1024;
export function envelope(site: PairSite, mode: Envelope, n: Resolution = 64) {
  if (
    ![16, 64, 256, 1024].includes(n) ||
    !["centered", "reserve", "physical"].includes(mode)
  )
    throw Error("Invalid cover");
  for (const [v, base] of [
    [site.A, 20],
    [site.B, 26],
  ] as const) {
    if (!(
      v.x >= base &&
      v.x <= base + 6 &&
      v.diameter >= 2.375 &&
      v.diameter <= 2.75
    ))
      throw Error("Invalid opening");
  }
  const bands = cache.get(n) ?? Array.from({ length: n }, (_, i) => band(i, n));
  cache.set(n, bands);
  function range(w: PairSite["A"], offset: boolean) {
    const x = I.decimal(w.x),
      bore = I.decimal(w.diameter);
    const d = mode === "physical" ? f(19, 8) : f(5, 2);
    let range: I | null = null;
    for (const k of bands) {
      if (!k || (offset && !k.move)) continue;
      const spare = bore.sub(d.mul(k.k)).div(f(2)).sub(f(9, 8).mul(k.g));
      if (spare.hi < 0n) continue;
      const axial = x.extend(mode === "centered" ? 0n : spare.hi).add(k.shift);
      const center = (offset ? axial.sub(k.move!) : axial)
        .div(k.denom)
        .mul(factor);
      range = range ? range.hull(center) : center;
    }
    return range;
  }
  const b = range(site.B, false);
  function bound(a: I | null) {
    if (!a || !b)
      return { upperMicros: null, excluded: true, reason: "no-grade" as const };
    // Include both orders. The lower and upper extrema may come from
    // different grade cells. Extra width only weakens an exclusion.
    const upper = a.sub(b).hull(b.sub(a)).upperMicros;
    return {
      upperMicros: upper,
      excluded: upper < 8000000,
      reason: "spacing" as const,
    };
  }
  const direct = bound(range(site.A, false));
  const jog = bound(range(site.A, true));
  return { mode, n, direct, jog, excluded: direct.excluded && jog.excluded };
}

export function certify(site: PairSite, mode: Envelope) {
  let check = envelope(site, mode, 16);
  for (const n of [64, 256, 1024] as const) {
    if (check.excluded) break;
    check = envelope(site, mode, n);
  }
  return check.excluded ? check : null;
}

// Recheck both patterns regardless of pin state. Ignoring a pin enlarges
// the feasible set, which is safe for a spacing exclusion.
export function coverage(site: PairSite) {
  const check = (mode: Envelope) => {
    let r = envelope(site, mode, 64);
    if (
      !r.excluded &&
      [r.direct, r.jog].some(
        (o) =>
          o.upperMicros !== null &&
          o.upperMicros >= 8e6 &&
          o.upperMicros < 8.03e6,
      )
    ) {
      r = certify(site, mode) ?? envelope(site, mode, 1024);
    }
    return r;
  };
  return {
    schema: "pair-spacing-1",
    site,
    requiredMicros: 8000000,
    centered: check("centered"),
    reserve: check("reserve"),
    physical: check("physical"),
    scope:
      "Nominal direct or A offset at 3/8 in/ft. In-plane drops, coaxial holes, 1/4 to 1/2 in/ft wall grades. Both wye orders. Ignores pins. No claim about other patterns or the physical site.",
  };
}
export type Coverage = ReturnType<typeof coverage>;
export function agrees(site: PairSite, record: Coverage) {
  try {
    const copy = coverage(site);
    if (
      record.schema !== copy.schema ||
      record.requiredMicros !== copy.requiredMicros
    )
      return false;
    for (const s of ["A", "B"] as const)
      if (
        site[s].x !== record.site[s].x ||
        site[s].diameter !== record.site[s].diameter
      )
        return false;
    for (const k of ["centered", "reserve", "physical"] as const) {
      const expected = copy[k],
        actual = record[k];
      if (
        expected.n !== actual.n ||
        expected.mode !== actual.mode ||
        expected.excluded !== actual.excluded
      )
        return false;
      for (const p of ["direct", "jog"] as const) {
        const l = expected[p],
          r = actual[p];
        if (
          l.excluded !== r.excluded ||
          l.upperMicros !== r.upperMicros ||
          l.reason !== r.reason
        )
          return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

// Enclose one direct wye at every permitted in-plane drop position.
// This ignores vent axes and all other pins, and allows the full physical
// bore, making an exclusion weaker but never dependent on grade samples.
export function directReach(w: PairSite["A"], n: Resolution = 64) {
  const bands = cache.get(n) ?? Array.from({ length: n }, (_, i) => band(i, n));
  cache.set(n, bands);
  const x = I.decimal(w.x),
    bore = I.decimal(w.diameter);
  let reach: I | null = null;
  for (const k of bands) {
    if (!k) continue;
    const spare = bore.sub(f(19, 8).mul(k.k)).div(f(2)).sub(f(9, 8).mul(k.g));
    if (spare.hi < 0n) continue;
    const center = x.extend(spare.hi).add(k.shift).div(k.denom);
    reach = reach ? reach.hull(center) : center;
  }
  return reach;
}

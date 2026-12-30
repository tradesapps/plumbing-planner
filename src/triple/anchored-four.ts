import { Vector3 as V } from "three";
import { type Challenge } from "./return-batch";
import { type Bend, down, stop, radians } from "./mixed";
import { relativeRolls } from "./street";
import { between } from "./four-return";
import {
  outletBox,
  sources,
  bandCorners,
  type Band,
  type Delta,
} from "./outlet-box";

const bends: Bend[] = [60, 45, 22.5];
const cos = (v: number) => Math.cos(v * radians);
type Seed = { turns: Bend[]; u: V; v: V; h: V; w: V; d: number };

// The middle center is on its mark at *every* reading. Keep d and
// the plumb cut fixed. Solve the remaining three cuts from the outlet.
// Clipping the plumb length here is a shortlist, not a clearance proof.
function screen(
  q: Challenge,
  seed: Seed,
  held: number | undefined,
  targets: Delta[],
  exposure: number,
  band?: Band,
) {
  const { s } = q,
    { turns, u, v, h, w, d } = seed,
    t = s.end;
  const g = t.grade / 12,
    a = -v.y - g * v.z,
    b = -h.y - g * h.z;
  const det = v.x * b - h.x * a;
  if (Math.abs(det) < 1e-8) return null;
  const x2 = s.x + d * u.x,
    x = t.x - x2,
    z = t.z - d * u.z;
  const depth = s.startY + d * u.y - t.y - z * g;
  const de = h.x / det,
    df = -v.x / det;
  let lo = held ?? 5.4375,
    hi = held ?? 16;
  function clip(c: number, rate: number) {
    if (Math.abs(rate) < 1e-12) return c > 0;
    if (rate > 0) lo = Math.max(lo, (1e-5 - c) / rate);
    else hi = Math.min(hi, (1e-5 - c) / rate);
    return lo <= hi;
  }
  for (const ref of band ? [band.source] : sources) {
    const [A, B, C, D] = turns.map((k) => stop(k, ref));
    lo = Math.max(lo, 5.4375, 6.1875 - A);
    if (lo > hi) return null;
    for (const [dx, dy, dz] of targets) {
      const y = depth - A - dy - g * dz;
      const e = ((x + dx) * b - h.x * y) / det,
        f = (v.x * y - a * (x + dx)) / det;
      if (
        !clip(e - B - C - 1.5 - exposure, de) ||
        !clip(f - C - D - 1.5 - exposure, df) ||
        !clip(
          z + dz - e * v.z - f * h.z - w.z * (0.75 + D),
          -de * v.z - df * h.z,
        ) ||
        !clip(x2 + e * v.x - 30.25, de * v.x) ||
        !clip(41.75 - x2 - e * v.x, -de * v.x)
      )
        return null;
    }
  }
  const [A, B, C, D] = turns.map((k) => stop(k, "family"));
  const cut = (lo + hi) / 2,
    y = depth - A - cut;
  const e = (x * b - h.x * y) / det,
    f = (v.x * y - a * x) / det;
  const last = (z - e * v.z - f * h.z) / w.z;
  const cuts = [cut, d - A - B, e - B - C, f - C - D, last - D];
  const rolls = relativeRolls([down, u, v, h, w]);
  return {
    s: { ...s, source: "family" as const, turns },
    build: { cuts, rolls },
  };
}

export function anchoredFour(
  q: Challenge,
  held?: number,
  band?: Band,
  exposure = 0.25,
) {
  const { s, gate } = q;
  if (
    !(exposure >= 0 && exposure <= 0.25) ||
    !gate ||
    s.x !== 36 ||
    s.startY !== 3.9375 ||
    (held !== undefined && (!Number.isFinite(held) || held < 1.5))
  )
    throw Error("Check gated return");
  const x = (gate.left + gate.right) / 2 - s.x;
  const w = new V(0, -s.end.grade, 12).normalize();
  const targets = bandCorners(band);
  let tried = 0,
    checked = 0;
  const open = () => ({ tried, checked, p: null, box: null });
  for (const spare of exposure < 0.25
    ? [0.0001, 0.005, 0.03125, 0.0625]
    : band
      ? [0.0001, 0.005, 0.03125, 0.0625, 0.125, 0.25]
      : [0.0625, 0.25, 0.005, 0.75, 1.5, 3]) {
    for (const a of band || exposure < 0.25 ? [60 as Bend] : bends)
      for (const b of bends) {
        const d =
            stop(a, "family") + stop(b, "family") + 1.5 + exposure + spare,
          ux = x / d,
          uy = -cos(a);
        if (ux * ux + uy * uy >= 1) continue;
        const u = new V(ux, uy, Math.sqrt(1 - ux * ux - uy * uy));
        for (const c of bends)
          for (const t of bends) {
            const turns = [a, b, c, t];
            for (
              let i = 90;
              i >= (band || exposure < 0.25 ? 75 : 0);
              i -= band || exposure < 0.25 ? 0.125 : 1
            )
              for (const sign of [-1, 1]) {
                const h = new V(
                  sign * Math.sin(i * radians),
                  -cos(i) * w.z,
                  cos(i) * w.y,
                );
                h.multiplyScalar(Math.sin(t * radians)).addScaledVector(
                  w,
                  cos(t),
                );
                if (-h.y < 1 / Math.sqrt(2305)) continue;
                for (const v of between(u, h, b, c)) {
                  tried++;
                  if (-v.y < 1 / Math.sqrt(2305)) continue;
                  const p = screen(
                    q,
                    { turns, u, v, h, w, d },
                    held,
                    targets,
                    exposure,
                    band,
                  );
                  if (!p) continue;
                  checked++;
                  const box = outletBox(q, p, true, held, true, band, exposure);
                  if (box.status === "pinned")
                    return { tried, checked, p, box };
                  if (checked >= 32) return open();
                }
              }
          }
      }
  }
  return open();
}

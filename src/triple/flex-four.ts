import { type Challenge } from "./return-batch";
import { type Bend, radians, down, stop } from "./mixed";
import { between } from "./four-return";
import { relativeRolls } from "./street";
import { outletBox, sources, corners } from "./outlet-box";
import { Vector3 as V } from "three";
import { heldDepth } from "./held-depth";

const bends: Bend[] = [60, 45, 22.5];
// The first inner spacing can vary across readings so long as the
// second center stays inside its original X interval. Eliminate the
// other three lengths and clip one interval per corner and reference.
function trial(
  q: Challenge,
  held: number,
  turns: Bend[],
  u: V,
  v: V,
  h: V,
  w: V,
  exposure: number,
) {
  const { s, gate } = q,
    t = s.end,
    g = t.grade / 12;
  const a = -v.y - v.z * g,
    b = -h.y - h.z * g,
    det = v.x * b - h.x * a;
  if (Math.abs(det) < 1e-9) return null;
  const fall = u.y + u.z * g;
  const de = (-u.x * b - h.x * fall) / det,
    df = (v.x * fall + a * u.x) / det;
  const span = [(gate!.left - s.x) / u.x, (gate!.right - s.x) / u.x];
  const side = t.x - s.x,
    deep = s.startY - held - t.y - g * t.z;
  let d = 0;
  for (const ref of sources) {
    const [A, B, C, D] = turns.map((k) => stop(k, ref));
    for (const [dx, dy, dz] of corners) {
      let lo = Math.max(Math.min(...span), A + B + (1.5 + exposure)),
        hi = Math.max(...span);
      if (lo >= hi) return null;
      function clip(value: number, rate: number) {
        if (Math.abs(rate) < 1e-11) return value > 0;
        if (rate > 0) lo = Math.max(lo, -value / rate);
        else hi = Math.min(hi, -value / rate);
        return lo < hi;
      }
      const depth = deep - A - dy - g * dz;
      const e = ((side + dx) * b - h.x * depth) / det,
        f = (v.x * depth - a * (side + dx)) / det;
      if (
        !clip(e - B - C - (1.5 + exposure), de) ||
        !clip(f - C - D - (1.5 + exposure), df) ||
        !clip(
          t.z + dz - v.z * e - h.z * f - w.z * (D + 0.75),
          -u.z - v.z * de - h.z * df,
        )
      )
        return null;
      if (ref === "family") d += (lo + hi) / 16;
    }
  }
  const [A, B, C, D] = turns.map((k) => stop(k, "family"));
  const depth = deep - A;
  const e = (side * b - h.x * depth) / det + de * d,
    f = (v.x * depth - a * side) / det + df * d;
  const last = (t.z - u.z * d - v.z * e - h.z * f) / w.z;
  const cuts = [held, d - A - B, e - B - C, f - C - D, last - D];
  const rolls = relativeRolls([down, u, v, h, w]);
  return {
    s: { ...s, source: "family" as const, turns },
    build: { cuts, rolls },
  };
}

export function flexFour(q: Challenge, held: number, exposure = 0.25) {
  const { s, gate } = q;
  if (!gate || (gate.left <= s.x && gate.right >= s.x))
    throw Error("Need an offset window");
  const w = new V(0, -s.end.grade, 12).normalize();
  const { possible, status } = heldDepth(q, held, exposure);
  let checked = 0,
    tried = 0;
  const open = () => ({ p: null, box: null, tried, checked, status });
  if (status !== "open") return open();
  for (const extra of [0, 0.03125, 0.0625, 0.125, 0.25, 0.5]) {
    for (const { a, b } of possible) {
      const d =
        stop(a, "family") + stop(b, "family") + (1.5 + exposure) + extra;
      const ux = ((gate.left + gate.right) / 2 - s.x) / d,
        uy = -Math.cos(a * radians);
      if (ux * ux + uy * uy >= 1) continue;
      const u = new V(ux, uy, Math.sqrt(1 - ux * ux - uy * uy));
      for (const c of bends)
        for (const t of bends) {
          const turns = [a, b, c, t];
          const sin = Math.sin(t * radians),
            cos = Math.cos(t * radians);
          const angle = Math.acos(
            (1 / Math.sqrt(2305) + w.y * cos) / (sin * w.z),
          );
          for (let i = 0; i <= 360; i++)
            for (const sign of [-1, 1]) {
              const theta = angle - (i * radians) / 16;
              const h = new V(
                sign * Math.sin(theta),
                -Math.cos(theta) * w.z,
                Math.cos(theta) * w.y,
              )
                .multiplyScalar(sin)
                .addScaledVector(w, cos);
              for (const v of between(u, h, b, c)) {
                tried++;
                if (-v.y < 1 / Math.sqrt(2305)) continue;
                const p = trial(q, held, turns, u, v, h, w, exposure);
                if (!p) continue;
                checked++;
                const box = outletBox(
                  q,
                  p,
                  true,
                  held,
                  false,
                  undefined,
                  exposure,
                );
                if (box.status === "pinned")
                  return { tried, checked, p, box, status };
                if (checked >= 12) return open();
              }
            }
        }
    }
  }
  return open();
}

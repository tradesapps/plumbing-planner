import { Vector3 as V } from "three";
import { type Challenge } from "./return-batch";
import { down, stop, type Bend, radians } from "./mixed";
import { depthFloor } from "./depth-floor";
import { relativeRolls, replayChain } from "./street";

const bends: Bend[] = [60, 45, 22.5];
const cos = (theta: number) => Math.cos(theta * radians);
function between(u: V, h: V, b: Bend, c: Bend) {
  const k = u.dot(h);
  if (Math.abs(k) >= 1 - 1e-12) return [];
  const a = (cos(b) - cos(c) * k) / (1 - k * k);
  const base = u
    .clone()
    .multiplyScalar(a)
    .addScaledVector(h, cos(c) - a * k);
  const r = 1 - base.lengthSq();
  if (r < 0) return [];
  const n = u.clone().cross(h).setLength(Math.sqrt(r));
  return [base.clone().add(n), base.sub(n)];
}

function fit(
  q: Challenge,
  turns: Bend[],
  axes: V[],
  lengths: number[],
  gap: number,
) {
  const { s, gate } = q;
  const { x, y, z, grade } = s.end;
  const parts = turns.map((angle) => ({
    angle,
    outlet: stop(angle, "family"),
    tip: 0,
  }));
  const span = new V();
  lengths.forEach((l, i) => span.addScaledVector(axes[i + 1], l));
  const last = (z - span.z) / axes[4].z;
  const drop = s.startY - y + span.y + last * axes[4].y;
  if (drop < s.startY + 1.5 + parts[0].outlet || last < parts[3].outlet + 0.75)
    return null;
  const cuts = [
    drop - parts[0].outlet,
    ...lengths.map((l, i) => l - parts[i].outlet - parts[i + 1].outlet),
    last - parts[3].outlet,
  ];
  if (cuts.slice(1, 4).some((x) => x < 1.5 + gap)) return null;
  const build = { rolls: relativeRolls(axes), cuts };
  const check = replayChain(-y, build, parts, {
    left: 28.75,
    right: 43.25,
    bottom: -12,
    z,
    offsetX: x - 36,
    outletGrade: grade,
  });
  const mid = check.centers[1].x;
  if (!check.screened || (gate && (mid < gate.left || mid > gate.right)))
    return null;
  return { s: { ...s, turns }, build, check };
}

// Construct the first and last inner axes independently. The second axis
// lies on both bend cones. Solve the remaining lateral offset on either
// free length, then close both exposed end cuts exactly.
export function fourth(q: Challenge, gap: number, limit = 400000) {
  const { s, gate } = q;
  if (
    s.x !== 36 ||
    s.startY !== 3.9375 ||
    s.source !== "family" ||
    !Number.isSafeInteger(limit) ||
    limit < 0
  )
    throw Error("Use the table return trial");
  const bound = depthFloor(s, gap);
  let probes = 0;
  if (bound.excluded)
    return { status: "depth", bound, p: null, probes } as const;
  const { x, grade } = s.end;
  const w = new V(0, -grade, 12).normalize();
  const middle = gate ? (gate.left + gate.right) / 2 : (36 + x) / 2;
  for (const surplus of [1 / 32, 0.001, 0.25, 0.5]) {
    for (const a of bends)
      for (const b of bends) {
        if (bound.rows.find((r) => r.a === a && r.b === b)!.short > 0) continue;
        const d = stop(a, s.source) + stop(b, s.source) + 1.5 + gap + surplus;
        const ux = (middle - 36) / d,
          uy = -cos(a);
        if (ux * ux + uy * uy >= 1) continue;
        const u = new V(ux, uy, Math.sqrt(1 - ux * ux - uy * uy));
        for (const c of bends)
          for (const t of bends) {
            const e =
              stop(b, s.source) + stop(c, s.source) + 1.5 + gap + surplus;
            const f =
              stop(c, s.source) + stop(t, s.source) + 1.5 + gap + surplus;
            for (let i = 0; i <= 720; i++)
              for (const sign of [-1, 1]) {
                if (probes++ >= limit)
                  return {
                    status: "budget",
                    probes: limit,
                    bound,
                    p: null,
                  } as const;
                const angle = (90 - i / 8) * radians;
                const h = new V(
                  sign * Math.sin(angle),
                  -Math.cos(angle) * w.z,
                  Math.cos(angle) * w.y,
                );
                h.multiplyScalar(Math.sin(t * radians)).addScaledVector(
                  w,
                  cos(t),
                );
                if (-h.y < 1 / Math.sqrt(2305)) continue;
                for (const v of between(u, h, b, c)) {
                  if (-v.y < 1 / Math.sqrt(2305)) continue;
                  const residual = x - middle - e * v.x - f * h.x;
                  for (const j of [0, 1]) {
                    const factor = j ? h.x : v.x;
                    if (Math.abs(factor) < 1e-10 || residual / factor < 0)
                      continue;
                    const lens = [d, e, f];
                    lens[j + 1] += residual / factor;
                    const p = fit(
                      q,
                      [a, b, c, t],
                      [down, u, v, h, w],
                      lens,
                      gap,
                    );
                    if (p)
                      return { status: "witness", probes, bound, p } as const;
                  }
                }
              }
          }
      }
  }
  return { status: "open", bound, probes, p: null } as const;
}

import { Vector3 as V } from "three";
import type { Challenge } from "./return-batch";
import { measure, type HeightPlan, uncertainty } from "./height-range";
import { planes, clearance } from "./box-planes";
import { parameterize, solveCorner } from "./box-solve";

export type Reference = "print" | "family";
export type Delta = [number, number, number];
const ends = [-uncertainty, uncertainty];
export const corners: Delta[] = ends.flatMap((x) =>
  ends.flatMap((y) => ends.map((z) => [x, y, z] as Delta)),
);
export const sources: Reference[] = ["family", "print"];
export type Band = { low: number; high: number; source: Reference };
export function bandCorners(band?: Band): Delta[] {
  if (!band) return corners;
  if (!(
    band.low >= -uncertainty &&
    band.high <= uncertainty &&
    band.low < band.high &&
    sources.includes(band.source)
  ))
    throw Error("Invalid height band");
  return corners.map(([x, y, z]) => [x, y < 0 ? band.low : band.high, z]);
}
type Base = ReturnType<typeof measure>;
function validate(d: Delta) {
  if (
    d.length !== 3 ||
    !d.every((v) => Number.isFinite(v) && Math.abs(v) <= uncertainty)
  )
    throw Error("Outside outlet box");
}
function replay(
  q: Challenge,
  nominal: Base,
  d: Delta,
  change: number[],
  source: Reference,
  hold: number | undefined,
  exposure: number,
) {
  const [dx, dy, dz] = d,
    t = q.s.end;
  const end = { ...t, x: t.x + dx, y: t.y + dy, z: t.z + dz };
  const cuts = nominal.build.cuts.map((c, i) => c + change[i]);
  const plan = {
    s: { ...nominal.s, end },
    build: { rolls: nominal.build.rolls, cuts },
  };
  return measure({ ...q, s: { ...q.s, end } }, plan, 0, source, hold, exposure);
}
function single(axes: V[], [x, y, z]: Delta, link: number) {
  const u = axes[link],
    w = axes.at(-1)!;
  if (Math.abs(u.x) < 1e-9) return null;
  const side = x / u.x,
    forward = (z - side * u.z) / w.z;
  const move = axes.map(() => 0);
  move[link] = side;
  move[axes.length - 1] = forward;
  move[0] = side * u.y + forward * w.y - y;
  return move;
}

export function outletBox(
  q: Challenge,
  p: HeightPlan,
  pinned: boolean,
  heldLength?: number,
  fixedFirstLink = false,
  band?: Band,
  exposure = 0.25,
) {
  if (!(exposure >= 0 && exposure <= 0.25)) throw Error("Check exposure");
  const nominal = measure(q, p, 0, "family");
  const targets = bandCorners(band);
  const inputs = (band ? [band.source] : sources).map((source) => {
    const base = measure(q, p, 0, source);
    return { source, base, ...planes(q, base, exposure) };
  });
  const axes = nominal.check.axes;
  if (fixedFirstLink && (!pinned || axes.length !== 5))
    throw Error("Lock the drop on a four-elbow return");
  function anchored(d: Delta, pin: number) {
    const offset = new V(...d).addScaledVector(axes[0], -pin);
    const basis = parameterize(axes.slice(1), offset, 0);
    return basis
      ? { change: [pin, ...basis.origin] }
      : { failed: "dependent final axes" };
  }
  const link = pinned
    ? undefined
    : axes
        .map((_, i) => i)
        .slice(1, -1)
        .find((i) =>
          targets.every((d) => {
            const m = single(axes, d, i);
            return (
              m && inputs.every((k) => clearance(k.limits, m).margin >= 1e-7)
            );
          }),
        );
  const fixed = heldLength ?? nominal.build.cuts[0];
  if (!Number.isFinite(fixed) || fixed < 1.5) throw Error("Check held drop");
  const hold = pinned ? fixed : undefined;
  const responses = inputs.map(({ source, base, limits, normals }) => {
    const pin = pinned ? fixed - base.build.cuts[0] : null;
    const tests = targets.map((d) => {
      const candidate = link
        ? { change: single(axes, d, link)! }
        : fixedFirstLink
          ? anchored(d, pin!)
          : solveCorner(axes, limits, new V(...d), pin);
      if (!candidate.change) return { d, failed: candidate.failed };
      const change = candidate.change;
      const { margin, name } = clearance(limits, change);
      const e = replay(q, nominal, d, change, source, hold, exposure);
      if (
        !e.ok ||
        margin <= 1e-8 ||
        (pinned && Math.abs(e.build.cuts[0] - fixed) > 1e-10)
      )
        return { d, failed: "replay " + name };
      return { d, change, margin };
    });
    return { source, tests, normals };
  });
  const failure = responses.flatMap((r) =>
    r.tests
      .filter((t) => !t.change)
      .map((t) => ({ source: r.source, d: t.d, reason: t.failed })),
  );
  const status = failure.length
    ? "open"
    : pinned
      ? "pinned"
      : link
        ? "single"
        : "split";
  const margin = Math.min(
    ...responses.flatMap((r) => r.tests.map((t) => t.margin ?? -Infinity)),
  );
  function at(d: Delta, source: Reference) {
    validate(d);
    if (band && (band.source !== source || d[1] < band.low || d[1] > band.high))
      throw Error("Outside verified band");
    if (failure.length) throw Error("Outlet range unresolved");
    const row = responses.find((t) => t.source === source)!;
    const move = axes.map(() => 0);
    for (const t of row.tests) {
      const weight = t.d.reduce((v, x, i) => {
        if (i === 1 && band)
          return (
            (v * (x === band.low ? band.high - d[i] : d[i] - band.low)) /
            (band.high - band.low)
          );
        return (v * (1 + d[i] / x)) / 2;
      }, 1);
      move.forEach((_, i) => (move[i] += weight * t.change![i]));
    }
    const e = replay(q, nominal, d, move, source, hold, exposure);
    if (!e.ok || (pinned && Math.abs(e.build.cuts[0] - fixed) > 1e-10))
      throw Error("Check interpolated cut list");
    return e;
  }
  function reading(d: Delta, source: Reference) {
    validate(d);
    if (band && (band.source !== source || d[1] < band.low || d[1] > band.high))
      throw Error("Outside verified band");
    if (!failure.length) return at(d, source);
    const k = inputs.find((row) => row.source === source)!;
    const v = fixedFirstLink
      ? anchored(d, fixed - k.base.build.cuts[0])
      : solveCorner(
          axes,
          k.limits,
          new V(...d),
          pinned ? fixed - k.base.build.cuts[0] : null,
        );
    if (!v.change) return null;
    const result = replay(q, nominal, d, v.change, source, hold, exposure);
    return result.ok ? result : null;
  }
  return { status, link, failure, margin, fixed, responses, at, reading };
}

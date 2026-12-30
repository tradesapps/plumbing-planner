import { Vector3 as V } from "three";
import {
  add,
  div,
  mul,
  one,
  real,
  sqrt,
  square,
  sub,
  unit,
} from "../bay/bounds";
import { inspectBore } from "../shower/opening";
import { parseFeet } from "../units";
import type { Plumb } from "./plumb";

export type Wall = {
  face: number;
  stackX: number;
  stackZ: number;
  rim: number;
};
export const exampleWall: Wall = {
  face: 3.5,
  stackX: 36,
  stackZ: 1.75,
  rim: 6,
};
export function readWall(job: Record<string, unknown>): Wall {
  const len = (v: unknown) => {
    const t = typeof v === "string" ? parseFeet(v) : null;
    if (t == null || !Number.isFinite(t)) throw Error("Check vent coordinates");
    return t * 12;
  };
  const face = job.studKind === "2x4" ? 3.5 : job.studKind === "2x6" ? 5.5 : 0;
  if (!face) throw Error("Check wall depth");
  return { face, stackX: len(job.ventX), stackZ: len(job.ventY), rim: 6 };
}
const n = (x: bigint) => Number(x) / Number(unit);
const at = (p: V, u: V, d: number) => p.clone().addScaledVector(u, d);
// Only the straight parallel feed, starting at the trap outlet stop.
// At any downstream tap a distance t in plan along +Z, the wall gets
// t farther away but the extra rise available is just g*t.
export function wallBound(a: Plumb, wall: Wall) {
  const { trial } = a.base;
  const { shoulder: p, q, deck } = trial;
  const rate = a.r.section.grade;
  if (
    a.r.main.sign !== 1 ||
    !(
      rate > 0 &&
      rate <= 1 &&
      wall.face > 0 &&
      p.z >= wall.face &&
      p.z >= wall.stackZ &&
      wall.rim >= 0
    )
  )
    throw Error("This screen needs a feed heading away from the wall");
  const g = div(real(rate), real(12)),
    c = div(one, sqrt(add(one, square(g))));
  const dz = sub(real(p.z), real(wall.face)),
    d = real(-p.y);
  const dx = sub(real(p.x), real(wall.stackX));
  const span = sub(real(p.z), real(wall.stackZ));
  // Bound the direct-to-stack projection over the whole arm using the
  // original plan direction as a supporting line to Euclidean distance.
  const length = sqrt(add(square(dx), square(span)));
  const slope = length.lo > 0n ? sub(div(span, length), g) : sub(real(0), g);
  const change = mul(slope, real(q.pipes.feed.length));
  const rise = add(d, real(deck));
  const floor = sub(dz, rise),
    stack = sub(length, rise);
  const rim = sub(floor, add(real(wall.rim), real(6)));
  // At the wall, consider a matching-grade low return ending in a
  // square 300, with the up leg pitched toward +Z. The elbow vertex
  // can be no farther into the room than its slab crossing.
  const available = sub(d, mul(g, dz));
  const hub = mul(real(3), c);
  return {
    floor: n(floor.lo),
    stack: n(stack.lo + (change.lo < 0n ? change.lo : 0n)),
    rim: n(rim.lo),
    returnDepth: n(available.hi),
    hubShort: n(sub(hub, available).lo),
    direct: n(dz.lo),
    rise: n(rise.hi),
  };
}

export type Tap = { arm: number; hole: number; wall: Wall };
// 401 reducing tee from the project 2 × 1½ branch example. Print-only
// takeoffs, independent of which 706X/601 source was selected.
export const tee = {
  inlet: 3 - 1.9375,
  outlet: 1.9375,
  branch: 2.1875,
  insert: 0.687,
};
export function localVent(a: Plumb, tap: Tap) {
  const { trial } = a.base;
  const { arm, hole, wall } = tap,
    { shoulder, q, deck } = trial;
  if (!(arm >= 0 && arm <= 120 && hole > 0 && hole <= 6))
    throw Error("Check the takeoff");
  const bound = wallBound(a, wall);
  const up = q.u.clone().setY(0).normalize().multiplyScalar(q.sf).setY(q.cf);
  const center = at(shoulder, q.u, arm);
  const before = at(center, q.u, -tee.inlet);
  const after = at(center, q.u, tee.outlet);
  const root = at(center, up, tee.branch);
  const face = at(root, up, tee.insert);
  // Centralize the hypothetical hole at mid-deck.
  const point = at(center, up, (deck / 2 - center.y) / up.y);
  const end = at(center, up, (deck + wall.rim + 6 - center.y) / up.y);
  const aperture = inspectBore(
    { id: "local", center: point, diameterIn: hole },
    deck,
    center,
    up,
    1.9,
    0.125,
  );
  // The far edge of the assumed 1.25 radius lip can be higher than
  // the axis. Reserve a 1.50″ radius at the junction and drain sockets.
  const lip = 1.25 * q.sf;
  const teeTop = Math.min(-face.y - lip, -before.y - 1.5 - 0.75 * q.sf);
  const minDepth = Math.max(
    (tee.branch + tee.insert) * q.cf + lip,
    1.5 + (tee.inlet + 0.75) * q.sf,
  );
  const depthStation = (minDepth + shoulder.y) / q.sf;
  const reach = trial.corner.distanceTo(shoulder);
  // Bracket a weir between virtual corner and outlet stop in projection.
  // No assertion about the actual crown location or tee acceptance.
  const first = Math.max(4, tee.inlet + 1.5, depthStation);
  const last = Math.min(
    60 - reach,
    2 / q.sf - reach,
    trial.feed - tee.outlet - 1.5,
  );
  const xGap =
    Math.min(...a.r.section.gates.map((j) => Math.abs(j.x - center.x))) -
    a.r.section.width / 2 -
    1.5;
  const result = !a.exportable
    ? "drain"
    : teeTop < -1e-9
      ? "deck"
      : arm < first - 1e-9 || arm > last + 1e-9
        ? "arm"
        : xGap < 0
          ? "bay"
          : aperture.radialGap < 0
            ? "opening"
            : aperture.diameterMargin < 0
              ? "allowance"
              : "local";
  const firstZ = point.z + (first - arm) / q.cf;
  const lastZ = point.z + (last - arm) / q.cf;
  return {
    a,
    tap,
    bound,
    center,
    before,
    after,
    root,
    face,
    point,
    end,
    up,
    aperture,
    teeTop,
    first,
    last,
    xGap,
    result,
    firstZ,
    lastZ,
    weir: [arm, arm + reach],
    drop: (arm + reach) * q.sf,
    cuts: [
      arm - tee.inlet,
      trial.feed - arm - tee.outlet,
      root.distanceTo(end),
    ],
  } as const;
}
type Raw = ReturnType<typeof localVent>;
export type LocalVent = Omit<Raw, "result"> & { result: Raw["result"] | "pin" };

export type HeldVent = { hole: V; diameter: number; pipe?: { from: V; to: V } };
export function holdVent(v: LocalVent, pipe = false): HeldVent {
  if (v.result !== "local" && v.result !== "allowance")
    throw Error("No verified local riser");
  return {
    hole: v.point.clone(),
    diameter: v.tap.hole,
    pipe: pipe ? { from: v.root.clone(), to: v.end.clone() } : undefined,
  };
}
export function recoverVent(a: Plumb, wall: Wall, held: HeldVent) {
  // For the matching grade, pierce(z) advances by 1/c per inch along
  // the arm. Center the available axial error. Convexity and symmetry
  // of the tilted sweep across the slab make this the best placement.
  const t = { wall, arm: 0, hole: held.diameter };
  const ref = localVent(a, t);
  const c = ref.up.y;
  const nominal = (held.hole.z - ref.point.z) * c;
  const clamp = (d: number) => Math.max(ref.first, Math.min(d, ref.last));
  const expected = held.pipe
    ? held.pipe.from.clone().sub(ref.root).dot(a.base.trial.q.u)
    : nominal;
  const arm = clamp(expected);
  const v = localVent(a, { ...t, arm });
  const err = held.pipe
    ? Math.max(
        v.root.distanceTo(held.pipe.from),
        v.end.distanceTo(held.pipe.to),
      )
    : 0;
  const atArm = (station: number) =>
    inspectBore(
      { id: "local", center: held.hole, diameterIn: held.diameter },
      a.settings.deck,
      at(ref.center, a.base.trial.q.u, station),
      v.up,
      1.9,
      0.125,
    );
  const aperture = atArm(arm);
  function window(extra: boolean) {
    const pass = (x: number) =>
      extra ? atArm(x).diameterMargin >= 0 : atArm(x).radialGap >= 0;
    if (ref.first > ref.last || !pass(clamp(nominal))) return null;
    const side = (edge: number) => {
      let ok = clamp(nominal),
        out = edge;
      if (pass(edge)) return edge;
      for (let i = 0; i < 48; i++) {
        const m = (ok + out) / 2;
        if (pass(m)) ok = m;
        else out = m;
      }
      return ok;
    };
    return { lo: side(ref.first), hi: side(ref.last) };
  }
  const physical = window(false),
    allowance = window(true);
  const result = !a.exportable
    ? "drain"
    : ref.first > ref.last
      ? "arm"
      : err > 1e-8
        ? "pin"
        : v.xGap < 0
          ? "bay"
          : aperture.radialGap < 0
            ? "opening"
            : aperture.diameterMargin < 0
              ? "allowance"
              : "local";
  return {
    trial: { ...v, aperture, result } as LocalVent,
    err,
    physical,
    allowance,
    nominal,
    held,
  };
}

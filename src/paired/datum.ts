import type { Assembly, Pin, TubeId } from "./assembly";
import { holds, sides } from "./assembly";
import type { Vector3 as V } from "three";
import sources from "./bim.json";

// Conditional fixed-center comparison. Keep all nominal angles and socket
// depths, even where an RFA lists a field with an ambiguous meaning.
const tee = sources["401"].row,
  wye = sources["601"].row;
const L = sources["300"].row.A,
  S = sources["304"].row.A,
  E = sources["321"].row.A;
const teeIn = tee.B - tee.C,
  wyeIn = wye.A - wye.B;
const tolerance = 1e-9; // numeric comparison, no physical allowance

export function compareStops(r: Assembly, pins: Pin[] = []) {
  if (!holds(r, pins)) throw Error("Start from the held assembly");
  function compare(
    id: TubeId,
    start: V,
    end: V,
    inset: number,
    outset: number,
    elbows = 0,
  ) {
    const p = r.cuts[id];
    if (!p) throw Error("Missing pipe");
    // Start and end are fixed intersections or free terminals. Measure both
    // ends along the actual cut axis, positive pointing from a towards z.
    const a = start.clone().addScaledVector(p.axis, inset);
    const z = end.clone().addScaledVector(p.axis, -outset);
    const shift = (from: V, to: V) => {
      const diff = to.clone().sub(from),
        motion = diff.dot(p.axis);
      if (diff.addScaledVector(p.axis, -motion).length() > tolerance)
        throw Error("Nonaxial datum shift");
      return Math.abs(motion) < tolerance ? 0 : motion;
    };
    const first = shift(p.a, a),
      last = shift(p.z, z);
    const change = last - first;
    const delta = Math.abs(change) < tolerance ? 0 : change;
    const gap = p.gap + delta;
    // Additional stress scenario only. The 300 "Hub Length" has not
    // been established to be its socket insertion depth.
    const stressGap = gap - elbows * (sources["300"].row["Hub Length"] - 0.75);
    return {
      id,
      held: pins.some((q) => q.id === id),
      first,
      last,
      cut: p.cut,
      delta,
      gap,
      stressGap,
      moves: first !== 0 || last !== 0,
      alternate: { a, z },
    };
  }
  const rows = [];
  for (const s of sides) {
    const {
      centers: { K, T, H, S: sweep, J },
      pipe,
      offset,
    } = r[s].model;
    rows.push(
      compare(`${s}.stub`, pipe.stub.a, K, 0, L, 1),
      compare(`${s}.arm`, K, T, L, teeIn, 1),
      compare(`${s}.vent`, T, pipe.vent.z, tee.A, 0),
      compare(`${s}.wall`, T, H, tee.C, L, 1),
      compare(`${s}.drop`, H, sweep, L, S, 1),
    );
    if (offset) {
      const first = offset.middle.a
        .clone()
        .addScaledVector(offset.middle.axis, -1.5);
      const last = offset.middle.z
        .clone()
        .addScaledVector(offset.middle.axis, 1.5);
      rows.push(
        compare(`${s}.before`, sweep, first, S, E),
        compare(`${s}.middle`, first, last, E, E),
        compare(`${s}.branch`, last, J, E, wye.C),
      );
    } else rows.push(compare(`${s}.branch`, sweep, J, S, wye.C));
  }
  const first = r[r.main.first].model.centers.J,
    last = r[r.main.last].model.centers.J;
  rows.push(
    compare("inlet", r.main.inlet.a, first, 0, wyeIn),
    compare("bridge", first, last, wye.B, wyeIn),
    compare("outlet", last, r.main.outlet.z, wye.B, 0),
  );
  if (rows.length !== Object.keys(r.cuts).length)
    throw Error("Incomplete comparison");
  return {
    rows,
    changed: rows.filter((q) => q.delta !== 0).length,
    shifted: rows.filter((q) => q.moves).length,
    heldConflicts: rows.filter((q) => q.held && q.moves).map((q) => q.id),
    negative: rows.filter((q) => q.gap < -tolerance).map((q) => q.id),
    hubStress: rows.filter((q) => q.stressGap < -tolerance).map((q) => q.id),
    assumption:
      "Revit A, B, C use the same datums as the drawing. Centers fixed. Catalog sockets. No physical verification.",
  };
}

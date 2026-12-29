import { Vector3 as V } from "three";
import {
  build,
  DEPTH,
  fixedBy,
  inletExposure,
  leg,
  RISE,
  TRAP_FACE,
} from "./model";
import { pipeDatums, type Straight } from "./pipe-datums";
import type { Session } from "./session";

export type Fitting = "trap" | "first" | "last";
export const catalog = {
  maker: "Charlotte Pipe",
  edition: "DC-DWV 2026-04-07",
  material: "ABS",
  size: 2,
  units: "in",
  url: "https://www.charlottepipe.com/uploads/documents/technical/Plastic_Pipe_Fittings_DC-DWV609.pdf",
  hub: { page: 10, datum: "C", depth: DEPTH },
  convention:
    "XYZ, Z up. Normal points out of the fitting. Full insertion assumed. Body and clearance unverified.",
};

function socket(
  s: Session,
  port: "inlet" | "outlet",
  face: V,
  normal: V,
  pipe: Straight | null,
) {
  const stop = face.clone().addScaledVector(normal, -DEPTH);
  const location = {
    port,
    face: face.toArray(),
    normal: normal.toArray(),
    stop: stop.toArray(),
  };
  if (!pipe) return { ...location, connection: null };
  const d = pipeDatums(s.pose, s.locks, pipe);
  // Flow enters the fitting at the downstream end of a straight and
  // leaves at the upstream end. Outward points from stop to face.
  const inlet = port === "inlet";
  const cutEnd = inlet ? "end" : "start";
  const stopError = stop.distanceTo(inlet ? d.cutEnd : d.cutStart);
  const faceError = face.distanceTo(inlet ? d.end : d.start);
  const axisError = normal.distanceTo(
    d.axis.clone().multiplyScalar(inlet ? -1 : 1),
  );
  if (
    Math.max(stopError, faceError, axisError) > 1e-9 ||
    (inlet ? d.after : d.before) !== DEPTH
  )
    throw Error("Socket does not match the " + pipe + " cut.");
  return {
    ...location,
    connection: {
      pipe,
      cutEnd,
      length: d.length,
      exposed: d.shown,
      stopError,
      faceError,
      axisError,
    },
  };
}
export function fittingDatums(s: Session, part: Fitting) {
  const p = s.pose,
    m = build(p);
  const heldBy = fixedBy(s.locks, part) ?? null;
  const state = {
    part,
    lock: s.locks[part],
    heldBy,
    held: heldBy ? s.locks[heldBy] : null,
  };
  if (part === "trap") {
    if (p.trap === null) throw Error("This job has no trap.");
    const exit = new V(0, 0, RISE).addScaledVector(m.i, TRAP_FACE);
    return {
      ...state,
      model: "706 X",
      page: 57,
      dimensions: {
        A: TRAP_FACE - DEPTH,
        B: 4.75,
        C: 2.25,
        reach: TRAP_FACE,
        rise: RISE,
      },
      intersection: null,
      inlet: socket(s, "inlet", new V(), new V(0, 0, 1), null),
      outlet: socket(s, "outlet", exit, m.i, "lead"),
    };
  }
  const first = part === "first",
    intersection = first ? m.first : m.last;
  const inlet = socket(
    s,
    "inlet",
    first ? m.start : m.face2,
    (first ? m.i : m.v).clone().negate(),
    first ? (inletExposure(p) === null ? null : "lead") : "pipe",
  );
  const outlet = socket(
    s,
    "outlet",
    first ? m.face1 : m.face,
    first ? m.v : m.axis,
    first ? "pipe" : p.tail === null ? null : "tail",
  );
  const F = leg(p.angle);
  return {
    ...state,
    model: p.angle === 45 ? "321" : "324",
    page: p.angle === 45 ? 32 : 33,
    dimensions: { A: F - DEPTH, faceLeg: F, angle: p.angle },
    intersection: intersection.toArray(),
    inlet,
    outlet,
  };
}
export function socketReport(s: Session) {
  const fittings = s.pose.trap === null ? [] : [fittingDatums(s, "trap")];
  fittings.push(fittingDatums(s, "first"), fittingDatums(s, "last"));
  return { catalog, fittings };
}
export type FittingDatums = ReturnType<typeof fittingDatums>;

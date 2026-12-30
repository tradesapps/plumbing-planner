import { Vector3 } from "three";
import figure from "./trap-figure.json";
import { gradeAngle } from "./direct";

export const required = 90 + gradeAngle;
export type Pair = [number, number, number];
export type Axis = { start: Pair; out: Pair };
export type Record706 = {
  part: "ABS-706-X";
  sizeIn: 2;
  kind: "points" | "revit" | "control";
  ports: [Axis, Axis];
  errorIn: number;
};
export function control(
  pitched: boolean,
  span: number,
  errorIn: number,
): Record706 {
  const a = pitched ? Math.atan(1 / 48) : 0;
  return {
    part: "ABS-706-X",
    sizeIn: 2,
    kind: "control",
    errorIn,
    ports: [
      { start: [0, 0, 0], out: [0, span, 0] },
      {
        start: [6, 2, 0],
        out: [6 + span * Math.cos(a), 2 - span * Math.sin(a), 0],
      },
    ],
  };
}
function classify(angle: number, lo: number, hi: number) {
  const permits = (v: number) => lo - 1e-10 <= v && hi + 1e-10 >= v;
  return {
    angle,
    lo,
    hi,
    square: permits(90),
    pitched: permits(required),
    flow: 180 - angle,
  };
}
const xyz = (v: unknown) => {
  if (
    !Array.isArray(v) ||
    v.length !== 3 ||
    !v.every((n) => Number.isFinite(n) && Math.abs(n) <= 1e6)
  )
    throw Error("Expected three finite coordinates in inches");
  return new Vector3(v[0], v[1], v[2]);
};
export function angleCheck(row: unknown) {
  const r = row as Record706;
  if (
    !r ||
    r.part !== "ABS-706-X" ||
    r.sizeIn !== 2 ||
    !["control", "points", "revit"].includes(r.kind) ||
    !Array.isArray(r.ports) ||
    r.ports.length !== 2
  )
    throw Error("Expected two 2″ ABS 706 X outward port axes");
  if (!Number.isFinite(r.errorIn) || r.errorIn < 0)
    throw Error("Specify a radial error per point");
  const values = r.ports.map((q) => {
    if (!q) throw Error("Missing port");
    const v = xyz(q.out).sub(xyz(q.start)),
      length = v.length();
    if (length <= 2 * r.errorIn || length < 1e-7)
      throw Error("Use a longer axis or check the point error");
    return {
      axis: v.normalize(),
      length,
      halfAngle: (Math.asin((2 * r.errorIn) / length) * 180) / Math.PI,
    };
  });
  const [a, b] = values;
  const angle =
    (Math.atan2(a.axis.clone().cross(b.axis).length(), a.axis.dot(b.axis)) *
      180) /
    Math.PI;
  const delta = a.halfAngle + b.halfAngle;
  const widths = values.map((p) => p.length);
  return {
    ...classify(
      angle,
      Math.max(0, angle - delta),
      Math.min(180, angle + delta),
    ),
    widths,
    delta,
    kind: r.kind,
    errorIn: r.errorIn,
  };
}
export function drawn(error: number) {
  const range = figure.bounds.find((k) => k.pixelError === error);
  if (!range) throw Error("Unknown figure precision");
  return range.angle
    ? classify(figure.outwardDegrees, range.angle[0], range.angle[1])
    : null;
}
// Equal length observations. A direction can move by asin(2e/L)
// when its endpoints can move by e each. Resolve even a reading
// half way between the two proposed angles.
export const separatingSpan = (errorIn: number) =>
  (2 * errorIn) / Math.sin((gradeAngle * Math.PI) / 720);

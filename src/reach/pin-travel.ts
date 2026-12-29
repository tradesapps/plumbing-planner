import { Vector3 } from "three";
import { build } from "./model";
import { heldMarks } from "./two-guarded-marks";
import { heldError, minimumProjection, type Errors } from "./two-error";
import { coneProjection, goalAxis } from "./outlet-cone";
import { placeOutlet, type PlaceOutlet } from "./outlet-proposal";
import type { TwoRequest } from "./two-cuts";
import type { Session } from "./session";
import type { Span } from "./segment";

export function pinTravel(
  s: Session,
  start: number[],
  r: TwoRequest,
  e: Errors,
  travel: Span,
  requested: number,
) {
  if (
    !Array.isArray(travel) ||
    travel.length !== 2 ||
    ![...travel, requested].every(Number.isFinite) ||
    travel[0] > travel[1] ||
    requested < travel[0] ||
    requested > travel[1]
  )
    throw Error("Supply a finite travel interval and a request inside it.");
  const ref = heldMarks(s, start, r, e);
  const dir = goalAxis(r);
  if (!dir) throw Error("Specify an aligned direction for travel.");
  const { peak, q } = coneProjection(s, start),
    m = build(s.pose);
  const normal = dir.clone().addScaledVector(m.v, -m.v.dot(dir));
  // Moving the target along the peak axis preserves the peak if the radial
  // component stays positive. Any connector error shifts q only parallel to v.
  if (
    build({ ...s.pose, turn: peak }).axis.distanceTo(dir) > 1e-11 ||
    q.dot(normal) + travel[0] * normal.lengthSq() <= 1e-10
  )
    throw Error(
      "Use the peak outlet direction and travel that stays on the same side of the connector axis.",
    );
  const rows: { cut: number; span: Span }[] = [],
    union: Span[] = [];
  const empty = (failure: string) => ({
    rows,
    union,
    covered: 0,
    failure,
    nearest: null,
  });
  if (!ref.best) return empty(ref.failure!);
  const { turn } = ref.best.fit.pose;
  const extreme = minimumProjection({ ...s.pose, turn }, dir, e.turn);
  const origin = new Vector3(...start);
  const lo = Math.ceil((r.minCut + e.outlet - 1e-12) * 16),
    hi = Math.floor((r.maxCut - e.outlet + 1e-12) * 16);
  const verify = (cut: number, x: number) => {
    const point = origin.clone().addScaledVector(dir, x).toArray();
    const pose = { ...s.pose, tail: cut - 0.75, turn };
    const range = heldError(s, point, r, pose, e);
    if (!range.covered) throw Error("Travel endpoint did not replay.");
    return { range, point };
  };
  for (let j = lo; j <= hi; j++) {
    const cut = j / 16;
    let [a, b] = travel;
    for (const u of [-e.connector, e.connector])
      for (const v of [-e.outlet, e.outlet]) {
        const end = build({
          ...s.pose,
          gap: s.pose.gap + u,
          tail: cut - 0.75 + v,
          turn: extreme,
        });
        // A ball intersects the line in a closed interval around the foot.
        const d = end.point.sub(origin),
          foot = d.dot(dir),
          miss = d.addScaledVector(dir, -foot).length();
        if (miss > r.tolerance + 1e-11) {
          a = Infinity;
          break;
        }
        const half = Math.sqrt(
          Math.max(0, (r.tolerance - miss) * (r.tolerance + miss)),
        );
        a = Math.max(a, foot - half);
        b = Math.min(b, foot + half);
      }
    if (a > b + 1e-11) continue;
    if (a > b) a = b = Math.max(travel[0], Math.min(travel[1], (a + b) / 2));
    verify(cut, a);
    verify(cut, b);
    rows.push({ cut, span: [a, b] });
  }
  if (!rows.length) return empty("no covered travel with these tape marks");
  rows.sort((x, y) => x.span[0] - y.span[0]);
  for (const {
    span: [a, b],
  } of rows) {
    const last = union.at(-1);
    if (last && last[1] >= a) last[1] = Math.max(last[1], b);
    else union.push([a, b]);
  }
  const covered = union.reduce((sum, [a, b]) => sum + b - a, 0);
  const { cut, shift } = rows
    .map(({ cut, span: [a, b] }) => ({
      cut,
      shift: Math.min(b, Math.max(a, requested)),
    }))
    .sort(
      (a, b) => Math.abs(a.shift - requested) - Math.abs(b.shift - requested),
    )[0];
  const { point, range } = verify(cut, shift);
  const cmd: PlaceOutlet = {
    type: "placeOutlet",
    point,
    cut,
    turn,
    axis: r.axis,
    degrees: r.degrees,
    minimumFall: r.minimumFall,
    minCut: r.minCut,
    maxCut: r.maxCut,
    tolerance: r.tolerance,
    held: {
      minConnector: r.minConnector,
      maxConnector: r.maxConnector,
      connector: m.cut,
      errors: e,
    },
  };
  placeOutlet(s, cmd);
  return {
    rows,
    union,
    covered,
    failure: null,
    nearest: { shift, adjust: shift - requested, range, cmd },
  };
}

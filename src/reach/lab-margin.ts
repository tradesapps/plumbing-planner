import { Vector3 } from "three";
import type { LabLimits } from "./lab-pair";
import type { EndChoice } from "./shared-connector";
import { heldError } from "./two-error";
import { build } from "./model";
import { axisError } from "./outlet-cone";
import type { Session } from "./session";

export function labMargin(state: Session, end: EndChoice, limits: LabLimits) {
  const r = { ...limits, axis: end.axis },
    m = build(state.pose);
  const delta = m.point.clone().sub(new Vector3(...end.point));
  // A and B both describe a dry assembly after keeping the connector.
  // Its measurement error stays in the envelope even when pinned.
  const worst = heldError(state, end.point, r, state.pose, limits.errors);
  if (!worst.covered || !worst.position || !worst.direction)
    throw Error("Cannot confirm the placement against these limits.");
  const pos = worst.position,
    axis = worst.direction;
  const nominal = {
    point: m.point.toArray(),
    delta: delta.toArray(),
    miss: delta.length(),
    axis: m.axis.toArray(),
    degrees: axisError(m.axis.toArray(), r)!,
  };
  const measures = [
    { name: "Tip", limit: r.tolerance, used: pos.miss },
    { name: "Axis", limit: r.degrees, used: axis.degrees },
    {
      name: "Connector stock",
      limit: Math.min(m.cut - r.minConnector, r.maxConnector - m.cut),
      used: limits.errors.connector,
    },
    {
      name: "Outlet stock",
      limit: Math.min(m.tailCut! - r.minCut, r.maxCut - m.tailCut!),
      used: limits.errors.outlet,
    },
  ];
  // Stock uses the distance from the nominal cut to the nearer stock
  // limit. Fall is a minimum, not a symmetric allowance.
  const margins = measures.map((x) => ({
    ...x,
    remaining: x.limit - x.used,
    fraction: x.limit > 1e-10 ? Math.min(1, x.used / x.limit) : null,
  }));
  const peak = Math.max(...margins.map((x) => x.fraction ?? -1));
  const tight = margins
    .filter((x) => x.fraction !== null && peak - x.fraction < 1e-9)
    .map((x) => x.name);
  return {
    nominal,
    position: pos,
    direction: axis,
    fall: worst.fall ?? null,
    margins,
    tight,
  };
}

import { seatB, type SeatPlan } from "./seat-b";
import { tapeRoll, type TapeSetting } from "./cross-tape";
import { Vector3 as V } from "three";
import { separateNonNeighbors, type Solid } from "../triple/interference";
import type { Tandem } from "./tandem";
import type { Combined } from "./combine";
import { dropB, wallPacket, type DropB } from "./drop-b";

const up = new V(0, 1, 0);
const pipe = 1.1875,
  vent = 0.95,
  body = 1.5;
const along = (p: V, u: V, d: number) => p.clone().addScaledVector(u, d);
export function crossingBay(q: Tandem) {
  const f = q.row.fixed,
    h = f.base.t.trial.h,
    bay = h.low.bay;
  const left = bay.studs[2] + bay.studWidth / 2,
    right = bay.studs[3] - bay.studWidth / 2,
    face = h.low.wall.face;
  const a = f.seat,
    b = f.end,
    u = b.clone().sub(a).normalize();
  if (
    left !== 12 ||
    right !== 26.5 ||
    face !== 3.5 ||
    a.x >= left ||
    b.x <= right ||
    u.z < 0
  )
    throw Error("Check fixed vent span");
  const at = (x: number) => along(a, u, (x - a.x) / u.x);
  // If B never leaves the bay and contains a ball of radius r at every
  // point on its path, its X extent is further limited by the studs.
  const low = at(left + pipe),
    high = at(right - pipe);
  const back = pipe * 2 + vent - high.z;
  const front = pipe * 2 + vent + low.z - face;
  return { a, b, u, at, low, high, left, right, face, back, front };
}

// Every virtual corner has a full radius 1.5 ball. Straight segments
// join points in the same inset rectangle, as do both fixed stops.
// At the crossing the nearest vent station in plan must be in its span.
export function chaseLimit(
  q: Tandem,
  d: DropB,
  extra: number,
  turned: boolean,
) {
  const b = crossingBay(q);
  const k = b.u.z / b.u.x,
    scale = Math.hypot(1, k);
  const ventZ = (x: number) => b.at(x).z;
  const stud = b.right - body;
  if (!(
    extra >= 1.5 &&
    extra <= 2 &&
    d.inlet.x >= b.left + body &&
    d.inlet.x <= stud &&
    d.inlet.z >= body &&
    d.inlet.z <= b.face - body
  ))
    throw Error("Outside rear crossing trial");
  const x = turned ? stud : d.inlet.x;
  const minimum = body + (pipe + vent) * scale - ventZ(x);
  const front = (b.face - body - ventZ(b.left + body)) / scale;
  if (
    front >= pipe + vent ||
    b.a.x > b.left - 1 ||
    b.b.x < b.right + 1 ||
    k > 0.03
  )
    throw Error("Check front and vent coverage");
  const room = extra - minimum;
  // Increase the distance from wall, stud and vent equally. If the
  // rectangle misses, keep its boundaries intact and show the shortfall.
  const reserve = Math.max(0, room / (1 + scale + (turned ? k : 0)));
  const side = turned ? x - reserve - d.inlet.x : 0;
  const offset = body - extra + reserve - d.inlet.z;
  return { minimum, room, reserve, side, offset, turned };
}
// The top always ends at Y=54.75 on Z=1.75. Keep the exact start of
// its vertical pipe as well. The upper return may have its own roll and cut.
export type TopB = { x: number; bottom: number; installed: boolean };
export function crossB(
  q: Tandem,
  d: DropB,
  offset: number,
  extra: number,
  solve?: "straight" | "rolled" | TapeSetting,
  top?: TopB,
) {
  const pinned = typeof solve === "object";
  const bay = crossingBay(q);
  if (pinned && (extra !== 1.59375 || d.inlet.z !== 1.75))
    throw Error("Check tape site");
  const tape = pinned
    ? tapeRoll(
        solve,
        bay.u.z / bay.u.x,
        bay.at(d.inlet.x).z,
        bay.right - body - d.inlet.x,
      )
    : undefined;
  const limit =
    !pinned && solve ? chaseLimit(q, d, extra, solve === "rolled") : undefined;
  const side = tape?.side ?? limit?.side ?? 0;
  if (tape) offset = tape.offset;
  if (limit) offset = limit.offset;
  if (
    (!limit && !tape && ![0, -1.75, -1.875, -2, -2.125].includes(offset)) ||
    d.source !== "print" ||
    !d.pass ||
    !Number.isFinite(offset + extra) ||
    extra < 0 ||
    extra > 6 ||
    Math.abs(offset) > 5
  )
    throw Error("Check B input");
  const start = along(d.inlet, up, 0.125);
  const end = start.clone().setY(54.75);
  if (top) {
    if (
      !limit ||
      ![23.625, 23.625 - 1 / 32, 23.625 - 3 / 64].includes(top.x) ||
      !(top.bottom >= 41 && top.bottom <= 45) ||
      typeof top.installed !== "boolean"
    )
      throw Error("Check top pin");
    end.set(top.x, 54.75, 1.75);
  }
  const ventPoint = bay.at(start.x);
  if (start.y >= ventPoint.y || end.y <= ventPoint.y)
    throw Error("Check crossing heights");
  const mid = ventPoint.y;
  const angle = Math.PI / 8;
  const tilted = Math.hypot(offset, side) / Math.tan(angle);
  const point = (y: number, z = 0) =>
    new V(start.x + (z === 0 ? 0 : side), y, start.z + z);
  const corners =
    offset === 0
      ? []
      : [
          point(mid - 6 - tilted),
          point(mid - 6, offset),
          point(mid + 6, offset),
          point(mid + 6 + tilted),
        ];
  if (top) {
    const last = end.clone().setY(top.bottom - 0.5);
    const rise =
      Math.hypot(last.x - corners[1].x, last.z - corners[1].z) /
      Math.tan(angle);
    corners[3] = last;
    corners[2] = corners[1].clone().setY(last.y - rise);
    if (corners[2].y <= mid) throw Error("Return below crossing");
  }
  const points = [start, ...corners, end];
  const planes = [-extra, bay.face] as const;
  let wall = Infinity,
    gap = Infinity,
    edge = Infinity;
  const solids: Solid[][] = [],
    names: string[] = [],
    axes: V[] = [];
  function cylinder(a: V, b: V, u: V, r: number): Solid {
    const z = r * Math.hypot(u.x, u.y);
    wall = Math.min(
      wall,
      a.z - z - planes[0],
      b.z - z - planes[0],
      planes[1] - a.z - z,
      planes[1] - b.z - z,
    );
    const dx = r * Math.hypot(u.y, u.z);
    edge = Math.min(
      edge,
      Math.min(a.x, b.x) - dx - bay.left,
      bay.right - Math.max(a.x, b.x) - dx,
    );
    return { a, b, axis: u, r };
  }
  const connector = {
    a: along(d.inlet, up, -27 / 32),
    b: along(start, up, 27 / 32),
  };
  solids.push([cylinder(connector.a, connector.b, up, body)]);
  names.push("100");
  const vertical = mid - connector.b.y - body - vent;
  if (connector.a.y < 2.25 || vertical < 1 || d.plan.cuts[0]! < 0.75 + 27 / 32)
    throw Error("Check lower coupling");
  let margin = Infinity;
  const pipes = points.slice(1).map((p, i) => {
    const prev = points[i],
      u = p.clone().sub(prev).normalize();
    const a = along(prev, u, i ? 0.5 : 0),
      b = along(p, u, i === corners.length ? 0 : -0.5);
    const length =
      p.distanceTo(prev) - (i ? 0.5 : 0) - (i === corners.length ? 0 : 0.5);
    const seating = (i ? 0.75 : 27 / 32) + (i === corners.length ? 0 : 0.75);
    margin = Math.min(margin, length - seating);
    if (i) {
      const v = axes[i - 1];
      if (Math.abs(u.dot(v) - Math.cos(angle)) > 1e-10)
        throw Error("Check turn");
      const left = along(prev, v, -1.25),
        right = along(prev, u, 1.25);
      edge = Math.min(
        edge,
        prev.x - body - bay.left,
        bay.right - prev.x - body,
      );
      wall = Math.min(
        wall,
        prev.z - planes[0] - body,
        planes[1] - prev.z - body,
      );
      solids.push([
        { a: prev, b: prev, r: body },
        cylinder(prev, left, v, body),
        cylinder(prev, right, u, body),
      ]);
      names.push("324 " + i);
      gap = Math.min(gap, Math.abs(prev.y - mid) - 1.25 - body - vent);
    }
    if (u.y * 48 < Math.hypot(u.x, u.z)) throw Error("Check descent");
    solids.push([cylinder(a, b, u, pipe)]);
    names.push("B pipe " + i);
    axes.push(u);
    // Distance to the infinite vent line. For the central vertical line
    // the common normal is horizontal. Other pipes lie above or below.
    if (i !== corners.length / 2)
      gap = Math.min(
        gap,
        Math.min(Math.abs(a.y - mid), Math.abs(b.y - mid)) - pipe - vent,
      );
    return { a, b, length };
  });
  if (
    top &&
    (pipes[4].a.y !== top.bottom ||
      pipes[4].a.x !== top.x ||
      pipes[4].a.z !== 1.75 ||
      !pipes[4].b.equals(end))
  )
    throw Error("Top pipe moved");
  const normal = up.clone().cross(bay.u).normalize();
  const distance = Math.abs(
    ventPoint.clone().sub(point(mid, offset)).dot(normal),
  );
  const clearance = distance - pipe - vent;
  // The vent varies in elevation across the bay. Use its entire vertical
  // span as an overestimate when testing the non-crossing parts.
  const dy = Math.max(mid - bay.at(bay.left).y, bay.at(bay.right).y - mid);
  const otherGap = Math.min(gap, vertical) - dy;
  const pairs = separateNonNeighbors(solids, names, axes);
  const pass =
    Math.min(clearance, edge, wall, otherGap, margin) >= 0 && pairs.separate;
  return {
    start,
    end,
    top,
    bay,
    offset,
    side,
    limit,
    tape,
    extra,
    corners,
    connector,
    pipes,
    axes,
    ventPoint,
    edge,
    wall,
    clearance,
    otherGap,
    margin,
    pairs,
    pass,
  };
}
export type CrossingB = ReturnType<typeof crossB>;

export const lowerStop = { bends: 3 as const, shift: -3 / 64 };
const modes = {
  straight: [0, 0],
  inside: [-2, 0],
  short: [-1.75, 2],
  thin: [-2, 1.5],
  chase: [-2, 2],
  tight: [-1.875, 2],
} as const;
export function bridge(
  q: Tandem,
  d: DropB,
  key: string,
  setting?: TapeSetting,
) {
  if (key === "seat") return crossB(q, d, -2, 2);
  if (key === "tape" && setting) return crossB(q, d, 0, 1.59375, setting);
  if (
    key === "rolled" ||
    key === "flat" ||
    key === "shallow" ||
    key === "roomy"
  )
    return crossB(
      q,
      d,
      0,
      key === "shallow" ? 1.5625 : key === "roomy" ? 1.75 : 1.59375,
      key === "flat" ? "straight" : "rolled",
    );
  if (!Object.hasOwn(modes, key)) throw Error("Unknown wall crossing");
  const [offset, extra] = modes[key as keyof typeof modes];
  return crossB(q, d, offset, extra);
}
export function bridgePacket(
  q: Tandem,
  tie: Combined | undefined,
  held: boolean,
  key: string,
  setting?: TapeSetting,
  access?: { plan: SeatPlan; headroom: number },
) {
  const args = [q, tie, held, "print", lowerStop] as const;
  const d = dropB(...args),
    v = bridge(q, d, key, setting);
  const seating =
    key === "seat" && access
      ? seatB(v, access.headroom, access.plan)
      : undefined;
  if (key === "seat" && !seating?.pass) throw Error("No screened final stroke");
  return { ...wallPacket(...args), ...crossingRecord(v, seating) };
}

export function crossingRecord(
  v: CrossingB,
  seating?: ReturnType<typeof seatB>,
) {
  if (!v.pass || (seating && !seating.pass))
    throw Error("No screened crossing");
  return {
    scope:
      (v.top ? "Both top stops fixed in the design. " : "B upper stop open. ") +
      "Existing vent, changed space behind the bay, added ABS 100 and four 324s. Check actual wall, fittings, supports, slope, usage and access. No fixture or approval claim.",
    crossingB: {
      upper: v.end,
      top: v.top,
      seating,
      vent: [v.bay.a, v.bay.b],
      connector: v.connector,
      number: 324,
      offset: v.offset,
      side: v.side,
      studGap: v.edge,
      tape: v.tape,
      extra: v.extra,
      clearance: v.clearance,
      wall: v.wall,
      pipes: v.pipes,
    },
  };
}

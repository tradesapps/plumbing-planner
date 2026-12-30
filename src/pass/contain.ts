import type { ReturnPlan } from "./bay-return";
import { add, sub, div, real, unit } from "../bay/bounds";
import { fallBudget, type Dimensions } from "./fall-budget";
import type { Receiver, Allow } from "./receiver";
import { exact } from "./receiver";
import { PIPE_OD } from "../data/fittings";

// Any one circular replacement containing the whole original opening
// can move its center by at most (D-D0)/2. A round pipe at a wood face
// can move by at most (D-P)/2 from that new center. The sum is exactly
// the radial slack in the relaxed diameter 2D-D0 around the original.
// Round that diameter up. This grants independent movements on both
// faces, unlimited along-joist space and no edge requirement.
export function reuseBound(
  site: Receiver,
  params: {
    extra?: number;
    source?: Dimensions;
    allowance?: Allow;
    maximum?: number;
  } = {},
) {
  const { extra = 0, source = "print", allowance = exact, maximum } = params;
  const p = site.section;
  if (!(
    extra >= 0 &&
    extra <= 0.5 &&
    p.joistDepth > 0 &&
    (maximum === undefined || maximum > 0)
  ))
    throw Error("Check opening dimensions");
  const cap =
    maximum === undefined ? div(real(p.joistDepth), real(3)) : real(maximum);
  const top = (x: bigint) => Number(x) / Number(unit);
  const gates = p.gates.map((h) => {
    const relaxed = sub(sub(add(cap, cap), real(h.diameter)), real(extra));
    return { ...h, diameter: top(relaxed.hi) };
  });
  const fitsSize =
    p.gates.every((h) => real(h.diameter).lo <= cap.hi) &&
    add(real(PIPE_OD[2]), real(extra)).lo <= cap.hi;
  const bound = fitsSize
    ? fallBudget(
        { ...site, section: { ...p, gates } },
        0,
        gates.length - 1,
        source,
        allowance,
      )
    : null;
  return { maximum: top(cap.hi), extra, source, fitsSize, bound };
}

type Disk = { z: number; depth: number; radius: number };
const span = (a: Disk, b: Disk) => Math.hypot(a.z - b.z, a.depth - b.depth);
function union(a: Disk, b: Disk): Disk {
  const d = span(a, b);
  if (a.radius >= d + b.radius) return a;
  if (b.radius >= d + a.radius) return b;
  const radius = (d + a.radius + b.radius) / 2;
  const t = (radius - a.radius) / d;
  return {
    z: a.z + (b.z - a.z) * t,
    depth: a.depth + (b.depth - a.depth) * t,
    radius,
  };
}
// Every ellipse contains the minor disk and fits inside the major disk.
// Pairwise containing circles give lower bounds. Grow each candidate to
// enclose all three outer disks for explicit upper bounds.
export function enclose(site: Receiver, plan: ReturnPlan, extra = 0) {
  const u = plan.axes.u;
  if (!(extra >= 0 && extra <= 0.5 && Math.abs(u.x) > 0))
    throw Error("Check pipe dimensions");
  return site.section.gates.map((h) => {
    const old = { z: site.boresZ, depth: h.depth, radius: h.diameter / 2 };
    const faces = [-1, 1].map((k) => {
      const t = (h.x + (k * site.section.width) / 2 - plan.entry.x) / u.x;
      return {
        z: plan.entry.z + t * u.z,
        depth: -plan.entry.y - t * u.y,
        radius: (PIPE_OD[2] + extra) / 2,
      };
    });
    const pairs = (q: Disk[]) => [
      union(q[0], q[1]),
      union(q[0], q[2]),
      union(q[1], q[2]),
    ];
    const minimum =
      2 * Math.max(...pairs([old, ...faces]).map((a) => a.radius));
    const outer = [
      old,
      ...faces.map((d) => ({ ...d, radius: d.radius / Math.abs(u.x) })),
    ];
    const choice = pairs(outer)
      .map((c) => ({
        ...c,
        radius: Math.max(...outer.map((h) => h.radius + span(h, c))),
      }))
      .sort((a, b) => a.radius - b.radius)[0];
    const max = site.section.joistDepth / 3;
    const edge =
      Math.min(choice.depth, site.section.joistDepth - choice.depth) -
      choice.radius;
    const ends = Math.min(choice.z, site.extent - choice.z) - choice.radius;
    const sufficient = 2 * choice.radius;
    const status =
      minimum > max + 1e-9
        ? "oversize"
        : sufficient < max - 1e-9 && edge >= 2 && ends >= 0
          ? "contained"
          : "check";
    return {
      index: h.index,
      old,
      faces,
      minimum,
      choice,
      sufficient,
      edge,
      ends,
      max,
      status,
    };
  });
}

import {
  build,
  DEPTH,
  inletExposure,
  parts,
  type Locks,
  type Pose,
} from "./model";

export type Straight = "lead" | "pipe" | "tail";
export function pipeDatums(p: Pose, locks: Locks, part: Straight) {
  const m = build(p);
  const shown =
    part === "lead" ? inletExposure(p) : part === "pipe" ? p.gap : p.tail;
  if (shown === null) throw Error("This assembly has no such straight piece.");
  const axis = part === "lead" ? m.i : part === "pipe" ? m.v : m.axis;
  const start =
    part === "lead"
      ? m.start.clone().addScaledVector(axis, -shown)
      : part === "pipe"
        ? m.face1
        : m.face;
  const end = part === "lead" ? m.start : part === "pipe" ? m.face2 : m.point;
  const before = part === "lead" && p.trap === null ? 0 : DEPTH;
  const after = part === "tail" ? 0 : DEPTH;
  const cutStart = start.clone().addScaledVector(axis, -before);
  const cutEnd = end.clone().addScaledVector(axis, after);
  const downstream = parts.slice(parts.indexOf(part));
  const heldBy =
    downstream.find((k) => locks[k] === "installed") ??
    downstream.find((k) => locks[k] === "pin");
  const length = shown + before + after;
  if (Math.abs(cutStart.distanceTo(cutEnd) - length) > 1e-9)
    throw Error("Cut endpoint mismatch.");
  return {
    part,
    axis,
    start,
    end,
    cutStart,
    cutEnd,
    before,
    after,
    shown,
    length,
    heldBy,
    lock: heldBy ? locks[heldBy] : "free",
  };
}
export type PipeDatums = ReturnType<typeof pipeDatums>;

// Look horizontally across the pipe. The up vector remains Z, including
// at the vertical singularity where any horizontal direction is valid.
export function cutFrame(d: PipeDatums) {
  const center = d.cutStart.clone().lerp(d.cutEnd, 0.5);
  const sight = d.axis.clone().set(d.axis.y, -d.axis.x, 0);
  if (!sight.lengthSq()) sight.set(1, 0, 0);
  sight.normalize();
  return { center, sight, span: Math.hypot(d.length, 2.375) * 1.45 };
}

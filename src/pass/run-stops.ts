import { locked, lockedPacket, type Setup } from "./locked";
import { ventSite } from "./vent-choice";
import { postRange } from "./post-range";

// The wall, B feed and the two stops through the deck stay pinned.
// Only A above the riser may change. Keep both main run stops on the
// wye. The branch stop moves unless the original arrangement survives.
export function stayLevel(s: Setup, budget = 2048) {
  if (!s.locks.vent || !s.locks.drop || (s.pitch ?? 0.25) !== 0.25)
    throw Error("Start with two original pins");
  const initial = locked(s);
  const base = initial.pick;
  const first = base.q.row.fixed.fitting!;
  const height = first.join.y;
  const site = ventSite(s.depth);
  function find(full: boolean) {
    return postRange(0, 0, full, budget, 0, false, {
      height,
      depth: s.depth,
      accept(cut, grade) {
        const t = site.trial(cut, 0, grade);
        return (
          (t.status === "conditional" || (!full && t.status === "allowance")) &&
          t.floor < s.depth - 1e-11 &&
          (full ? t.q.row.extra.reserve : t.q.row.physical.gap) > 1e-11
        );
      },
    });
  }
  const full = base.status === "pass" ? undefined : find(true);
  const bare =
    full && !full.witness && base.status === "clash" ? find(false) : undefined;
  const path = full?.witness ?? bare?.witness;
  const picked = path?.fixed ?? base.q.row.fixed;
  const config: Setup = path
    ? {
        depth: s.depth,
        between: false,
        pitch: picked.pitch,
        locks: {
          drop: s.locks.drop,
          vent: {
            cut: path.cut,
            ends: [picked.seat.toArray(), picked.end.toArray()],
          },
        },
      }
    : s;
  const result = path ? locked(config) : initial;
  const { pick } = result;
  const next = pick.q.row.fixed.fitting!;
  const drift = Math.max(
    first.join.distanceTo(next.join),
    first.above.distanceTo(next.above),
    first.below.distanceTo(next.below),
  );
  if (
    drift > 1e-10 ||
    pick.index !== base.index ||
    (pick.status === "clash" && path) ||
    (full?.witness && pick.status !== "pass")
  )
    throw Error("Station or selected drop changed");
  const status =
    pick.status === "pass"
      ? "pass"
      : full?.status !== "excluded"
        ? "unfinished"
        : pick.status === "allowance"
          ? "allowance"
          : bare?.status === "excluded"
            ? "excluded"
            : "unfinished";
  return {
    s,
    base,
    first,
    height,
    config,
    result,
    pick,
    drift,
    status,
    full,
    bare,
    angle: (first.branch.angleTo(next.branch) * 180) / Math.PI,
    move: first.branchStop.distanceTo(next.branchStop),
  };
}

export function levelPacket(s: Setup) {
  const r = stayLevel(s);
  if (r.status !== "pass") throw Error("No full layout");
  return {
    ...lockedPacket(r.config, r.pick.id),
    rotation: {
      original: s,
      below: r.first.below,
      above: r.first.above,
      branch: r.first.branchStop,
      degrees: r.angle,
      distance: r.move,
    },
  };
}

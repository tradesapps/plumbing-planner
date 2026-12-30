import type { CrossingB } from "./cross-b";

// Only the final axial strokes from aligned, staged positions. An entire
// rigid section translates upward by u before dropping into the sleeve.
// Horizontal offsets, pipe separation at the vertical crossing and all
// intra-group distances are invariant. Other vent gaps can shrink by u.
export type SeatPlan = "whole" | "staged";
export function seatB(q: CrossingB, headroom: number, plan: SeatPlan) {
  if (
    !q.pass ||
    q.corners.length !== 4 ||
    !Number.isFinite(headroom) ||
    headroom < 0 ||
    headroom > 2 ||
    !["whole", "staged"].includes(plan)
  )
    throw Error("Check axial seating trial");
  const lower = q.connector.b.y - q.start.y;
  const top = q.pipes[4],
    corner = q.corners[3],
    upper = corner.y + 1.25 - top.a.y;
  if (
    Math.abs(lower - 27 / 32) > 1e-9 ||
    Math.abs(upper - 0.75) > 1e-9 ||
    Math.abs(q.axes[0].y - 1) > 1e-10 ||
    Math.abs(q.axes[4].y - 1) > 1e-10
  )
    throw Error("Check seat depths");
  const firstTop = plan === "whole" ? q.end.y : corner.y + 1.5;
  const secondLift = plan === "whole" ? 0 : upper;
  const maxHeight = Math.max(firstTop + lower, q.end.y + secondLift);
  const ceiling = q.end.y + headroom;
  const margin = ceiling - maxHeight;
  const ventBound = Math.min(q.clearance, q.otherGap - lower);
  // During the final separate drop the top tube approaches the rest
  // from above. Its only intended overlap is the last socket.
  const above = top.a.y - (q.corners[2].y + 1.25 + 1.5);
  const pass = margin >= 0 && ventBound >= 0 && above >= 0;
  return {
    plan,
    lower,
    upper,
    firstTop,
    secondLift,
    ceiling,
    headroom,
    maxHeight,
    margin,
    ventBound,
    above,
    pass,
  };
}
export type Seating = ReturnType<typeof seatB>;
export function stagePose(q: Seating, fraction: number) {
  if (!(fraction >= 0 && fraction <= 1)) throw Error("Check stroke fraction");
  const second = q.plan === "staged" && fraction >= 0.5;
  const group =
    q.lower * (1 - Math.min(1, fraction * (q.plan === "staged" ? 2 : 1)));
  const top =
    q.plan === "whole"
      ? group
      : second
        ? q.secondLift * (2 - 2 * fraction)
        : null;
  return { group, top, second };
}

export type Stroke = { seat: Seating; fraction: number };
export function seatPanel({ seat: q, fraction }: Stroke) {
  const p = stagePose(q, fraction);
  return `<strong>${q.pass ? "Final strokes clear" : "Final stroke blocked"}</strong>
 <p>${Math.abs(q.margin)}″ ${q.margin < 0 ? "short overhead. The finished shape still fits." : "left overhead at the start of the highest stroke."}</p>
 <p>${p.second ? "Top pipe alone" : q.plan === "whole" ? "Entire upper section" : "First drop without top pipe"} · ${+(p.second ? p.top! : p.group).toFixed(4)}″ to seat.</p>
 <p>Only from the aligned start. No test of staging, assembly access or glue. The lower sleeve and shower vent stay fixed.</p>`;
}

// One rigid middle group, both outer ends installed. At an aligned
// start outside the lower sleeve it must be lifted by at least lower.
// At the other end its top socket face must lie below the fixed pipe.
export function opposedSeats(q: CrossingB) {
  if (!q.top?.installed || !q.pass || q.corners.length !== 4)
    throw Error("Check fixed stops");
  const minLift = q.connector.b.y - q.pipes[0].a.y;
  const maxLift = q.pipes[4].a.y - (q.corners[3].y + 1.25);
  if (!(minLift > 0 && maxLift < 0)) throw Error("Check socket orientations");
  return { minLift, maxLift, shortfall: minLift - maxLift };
}

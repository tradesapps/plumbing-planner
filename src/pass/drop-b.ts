import { shiftedThree, type Travel } from "./shift-b";
import { fourB, nearThree, nearFive } from "./four-b";
import { Vector3 as V } from "three";
import { streetBound, headroom, type DataSet } from "../triple/headroom";
import { streetPlan, streetReplay } from "../triple/street";
import { port, tandemPacket, type Tandem } from "./tandem";
import { combinedPacket, type Combined } from "./combine";
import { seam } from "./section";

export const dropWall = new V(23.625, 4.6875, 1.75);
export const boreRadius = 1.3125;
// Charlotte DC-DWV April 2026 p.11, 2" ABS 100. A is the stop gap,
// B is the entire sleeve. Use equal sockets on this symmetric drawing.
const gap = 1 / 8,
  socket = (1 + 13 / 16 - gap) / 2;
const down = new V(0, -1, 0);
const cut = (a: V, b: V) => ({ a, b, length: a.distanceTo(b) });
const horizontal = port.z - dropWall.z;
const references = (source: DataSet) => ({
  hubs: headroom(
    horizontal,
    0.75 - port.y,
    source === "print" ? "print" : "revit324",
  ),
  street: streetBound(horizontal, 0.75 - port.y, source),
});
const limits = { print: references("print"), table: references("table") };

export function dropB(
  q: Tandem,
  tie: Combined | undefined,
  held: boolean,
  source: DataSet,
  choice?: Travel | number | "five" | "near" | "left" | "right",
) {
  if (tie && (held || q !== tie.layout))
    throw Error("Cannot split or substitute the pinned feed");
  const h = q.row.fixed.base.t.trial.h;
  const { bay, wall } = h.low,
    deck = h.settings.deck;
  const { gates, width, joistDepth } = h.r.section;
  const left = gates[1].x + width / 2,
    right = gates[2].x - width / 2;
  const wallGap = Math.min(dropWall.z, wall.face - dropWall.z) - boreRadius;
  const studGap =
    Math.min(...bay.studs.map((x) => Math.abs(x - dropWall.x))) -
    bay.studWidth / 2 -
    boreRadius;
  const { highBottom } = seam(q.row.fixed, q.row.fixed);
  if (
    deck !== 0.75 ||
    dropWall.y <= deck + bay.plate ||
    highBottom <= dropWall.y ||
    left !== 16.75 ||
    right !== 31.25 ||
    joistDepth !== 9.25
  )
    throw Error("Recheck the wall and deck geometry");
  const feed = tie?.feed ?? q.B.pipes.feed;
  const v = q.B.v;
  const coupling = held
    ? {
        part: "100",
        before: feed.a.clone().addScaledVector(v, -gap),
        after: feed.a,
        socket,
        start: feed.a.clone().addScaledVector(v, -gap - socket),
        end: feed.a.clone().addScaledVector(v, socket),
      }
    : null;
  const terminal = coupling?.before ?? feed.b;
  // Construct in the smaller landing frame. Translate, extend on grade,
  // and replay to the actual stop, with this bay's four limits.
  const moving = typeof choice === "object" ? choice : undefined;
  const shift = moving?.shift ?? 0;
  const forward = moving?.bends === 5 ? (moving.forward ?? 0) : 0;
  const radius = Math.hypot(shift, forward);
  if (
    !Number.isFinite(radius) ||
    radius > 0.125 ||
    (moving && ![3, 5].includes(moving.bends))
  )
    throw Error("Check travel in fixed opening");
  const inlet = dropWall
    .clone()
    .setX(dropWall.x + shift)
    .setZ(dropWall.z + forward);
  const boreGap = boreRadius - 1.1875 - radius;
  const offset = inlet.clone().sub(new V(36, 3.9375, 0));
  const world = (p: V) => p.clone().add(offset);
  const z = terminal.z - offset.z;
  const depth = deck - terminal.y;
  const input = { source, side: 1 as const, short: 3.125, depth };
  const frame = {
    left: left - offset.x,
    right: right - offset.x,
    bottom: -joistDepth - offset.y,
    z,
    offsetX: port.x - inlet.x,
  };
  const compact = typeof choice === "number";
  const four = choice === "left" || choice === "right";
  const five = choice === "five" || moving?.bends === 5;
  if ((choice === "near" || moving?.bends === 3) && source !== "print")
    throw Error("Use the catalog for this trial");
  if (five && source !== "table") throw Error("Use table for this trial");
  const { plan, check } =
    moving?.bends === 3
      ? shiftedThree(depth, frame)
      : five
        ? nearFive(depth, frame, moving?.bends === 5 ? moving.roll : 0)
        : choice === "near"
          ? nearThree(depth, frame)
          : four
            ? fourB(depth, source, frame, choice === "left" ? 1 : -1)
            : (() => {
                const plan = streetPlan(
                  { ...input, depth: depth - (z - 32) / 48 },
                  typeof choice === "number" ? choice : undefined,
                );
                plan.cuts[6] = plan.cuts[6]! + (z - 32) / v.z;
                return {
                  plan,
                  check: streetReplay(input, plan, compact, frame),
                };
              })();
  const n = plan.rolls.length;
  const starts = check.starts.map(world),
    ends = check.ends.map(world),
    centers = check.centers.map(world);
  const residual = ends[n].distanceTo(terminal);
  const feedCut = coupling ? feed : cut(starts[n], feed.b);
  const tail = coupling ? cut(starts[n], terminal) : null;
  const step = coupling ? socket : 0.75;
  const engagement = Math.min(
    feedCut.length - step - 0.75,
    tail ? tail.length - socket - 0.75 : Infinity,
  );
  // Section before the datum stays in B's bay. The downstream segment
  // already has the receiver checks. Reserve a full 1.5" for the sleeve.
  const sleeveGap = coupling
    ? Math.min(
        ...[coupling.start, coupling.end].flatMap((p) => [
          p.x - left,
          right - p.x,
          -p.y,
          p.y + joistDepth,
        ]),
      ) - 1.5
    : null;
  if (
    residual > 1e-8 ||
    check.axes[n].distanceTo(v) > 1e-9 ||
    feed.a.distanceTo(port) > 1e-8 ||
    feed.b.distanceTo(port.clone().addScaledVector(v, feed.length)) > 1e-8 ||
    (held && feedCut !== q.B.pipes.feed) ||
    starts[n].z >= port.z - 2
  )
    throw Error("Check the B feed, direction and seated ends");
  const pass =
    check.screened &&
    Math.min(boreGap, wallGap, studGap, sleeveGap ?? Infinity, engagement) >= 0;
  const parts =
    moving?.bends === 3
      ? [319, 323, 326]
      : five
        ? [319, 326, 326, 321, 326]
        : choice === "near"
          ? [319, 320, 324]
          : four
            ? [319, 323, 324, 324]
            : compact
              ? [319, 326, 326, 324, 324, 326]
              : [319, 326, 326, 324, 324, 324];
  const squareMiss = 90 - (Math.acos(down.dot(v)) * 180) / Math.PI;
  const sideMiss = Math.abs(dropWall.x - port.x) - (boreRadius - 1.1875);
  return {
    source,
    parts,
    compact,
    plan,
    check,
    starts,
    ends,
    centers,
    pass,
    residual,
    feedCut,
    tail,
    coupling,
    inlet,
    shift,
    forward,
    radius,
    boreGap,
    allowanceGap: boreGap - 1 / 16,
    wallGap,
    studGap,
    sleeveGap,
    engagement,
    squareMiss,
    sideMiss,
    limits: limits[source],
  };
}
export type DropB = ReturnType<typeof dropB>;

export function wallPacket(
  q: Tandem,
  tie: Combined | undefined,
  held: boolean,
  source: DataSet,
  choice?: Travel | number | "five" | "near" | "left" | "right",
) {
  const d = dropB(q, tie, held, source, choice);
  if (!d.pass) throw Error("No screened wall connection");
  const base = tie ? combinedPacket(tie) : tandemPacket(q);
  const b = "combined" in base ? base.combined.b : base.shared.b;
  b.feed = d.feedCut;
  return {
    ...base,
    scope:
      "B from a plumb stop. Fixed upper riser and stud holes, proposed deck and plate openings. Inclined shower. Trial shells, nominal dimensions, no installation, capacity or vent verdict.",
    wallB: {
      source,
      parts: d.parts,
      wall: d.inlet,
      holeAxis: dropWall,
      shift: d.shift,
      forward: d.forward,
      boreGap: d.boreGap,
      allowanceGap: d.allowanceGap,
      boreDiameter: 2 * boreRadius,
      rolls: d.plan.rolls,
      beforeBends: d.plan.cuts.slice(0, -1),
      deckGap: d.check.deckGap,
      tail: d.tail,
      coupling: d.coupling,
      datum: port,
    },
  };
}

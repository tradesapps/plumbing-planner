import { closeMain, solveHeldB, type Positions } from "./tandem";
import { dropB, wallPacket } from "./drop-b";
import { crossB, crossingBay, crossingRecord, type TopB } from "./cross-b";
import { seatB, opposedSeats } from "./seat-b";

export type RequestB = {
  positions: Positions;
  loose: boolean;
  flat?: boolean;
  near?: number;
  top?: TopB;
  extra: number;
  headroom: number;
  budget: number;
};
const centered = ["left", "right", undefined] as const;
const shifts = [-1 / 32, -3 / 64].map((shift) => ({
  bends: 3 as const,
  shift,
}));
export function proposeB(request: RequestB) {
  const { positions, loose, extra, headroom, budget } = request;
  if (
    typeof loose !== "boolean" ||
    !Number.isSafeInteger(budget) ||
    budget < 0 ||
    !(
      (extra === 0 || extra >= 1.5) &&
      extra <= 2 &&
      headroom >= 0 &&
      headroom <= 2
    )
  )
    throw Error("Check joint limits");
  const main = solveHeldB(positions, request.flat);
  const bay = crossingBay(main.initial);
  if (extra < bay.back - 1e-9)
    return { status: "bay" as const, bay, main, checked: 0 };
  const near =
    request.flat &&
    request.near !== undefined &&
    main.state === "unresolved" &&
    main.best < 8.25
      ? closeMain(positions.b, request.near)
      : undefined;
  const q = main.result ?? (near?.clear ? near.q : null);
  if (!q) return { status: "main" as const, bay, main, checked: 0, near };
  const pin = main.initial.B.pipes.feed;
  if (
    !pin.a.equals(q.B.pipes.feed.a) ||
    !pin.b.equals(q.B.pipes.feed.b) ||
    !bay.a.equals(q.row.fixed.seat) ||
    !bay.b.equals(q.row.fixed.end)
  )
    throw Error("Pin moved");
  const choices = loose ? [...shifts, ...centered] : [...centered];
  const orders = request.top?.installed
    ? (["opposed"] as const)
    : (["whole", "staged"] as const);
  const rows = [];
  let checked = 0;
  loop: for (const choice of choices) {
    if (checked >= budget) break;
    const d = dropB(q, undefined, true, "print", choice);
    if (!d.pass) throw Error("Recheck lower controls");
    for (const turn of ["straight", "rolled"] as const) {
      const over = crossB(q, d, 0, extra, turn, request.top);
      for (const order of orders) {
        if (checked >= budget) break loop;
        checked++;
        const closure =
          over.pass && order === "opposed" ? opposedSeats(over) : null;
        const seating =
          over.pass && order !== "opposed"
            ? seatB(over, headroom, order)
            : null;
        const margin = Math.min(
          d.check.bay,
          d.check.pairs.margin,
          d.allowanceGap,
          over.clearance,
          over.wall,
          over.edge,
          seating?.margin ?? Infinity,
        );
        rows.push({
          id: checked,
          choice,
          d,
          turn,
          over,
          order,
          seating,
          closure,
          margin,
          exception: !!near && !!seating?.pass,
          pass: !near && !!seating?.pass,
        });
      }
    }
  }
  const total = choices.length * 2 * orders.length,
    complete = checked === total;
  const solutions = rows
    .filter((x) => x.pass)
    .sort((a, b) => a.d.parts.length - b.d.parts.length || b.margin - a.margin);
  return {
    status: "menu" as const,
    bay,
    main,
    q,
    near,
    rows,
    solutions,
    complete,
    checked,
    total,
  };
}

export type MenuB = Extract<ReturnType<typeof proposeB>, { status: "menu" }>;
export type TrialB = MenuB["rows"][number];

// Recompute from the displayed request and stable enumeration index.
// No stale geometry or caller-supplied status can reach this export.
export function proposalPacket(request: RequestB, id: number) {
  const found = proposeB(request);
  if (found.status !== "menu") throw Error("No proposal for this site");
  const row = found.solutions.find((x) => x.id === id);
  if (!row?.seating?.pass)
    throw Error("No screened proposal for this selection");
  const { main, q, checked, total, complete } = found;
  const { initial } = main;
  return {
    ...wallPacket(q, undefined, true, "print", row.choice),
    ...crossingRecord(row.over, row.seating),
    proposal: {
      request,
      id,
      checked,
      total,
      complete,
      turn: row.turn,
      plan: row.order,
      stationA: q.a,
      stationB: q.b,
      feedStart: initial.B.pipes.feed.a,
      feedEnd: initial.B.pipes.feed.b,
      vent: [initial.row.fixed.seat, initial.row.fixed.end],
      margin: row.margin,
      note:
        "One screened synthetic option. The vent, B feed and B diagonal stay fixed. " +
        (request.top
          ? "The design fixes both top pipe ends. "
          : "The free upper B endpoint follows its selected plumb axis. ") +
        "Only final seating strokes from staged positions were checked. No field or code verdict.",
    },
    pins: {
      hold: "b",
      start: request.positions,
      initialA: initial.A.pipes.diagonal,
      initialB: initial.B.pipes.diagonal,
      fixedFeed: initial.B.pipes.feed,
      fixedTop: request.top ? row.over.pipes[4] : undefined,
    },
  };
}

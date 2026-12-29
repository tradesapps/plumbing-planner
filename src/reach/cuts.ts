import { clockSheet } from "./clocking";
import {
  build,
  DEPTH,
  fixedBy,
  inletExposure,
  type Part,
  type State,
} from "./model";
import type { Session } from "./session";

export function cutPlan({ pose: p, locks }: Session) {
  const m = build(p);
  const rows: {
    direction: number[];
    fall: number;
    run: number;
    grade: number | null;
    slope: "level" | "rising" | "falling";
    part: Part;
    label: string;
    state: State;
    heldBy?: Part;
    exposed: number;
    sockets: number;
    cut: number;
  }[] = [];
  function add(
    part: Part,
    label: string,
    exposed: number | null,
    sockets: number,
  ) {
    if (exposed === null) return;
    const heldBy = fixedBy(locks, part);
    const axis = part === "lead" ? m.i : part === "pipe" ? m.v : m.axis;
    const cut = exposed + sockets * DEPTH;
    const horizontal = Math.hypot(axis.x, axis.y);
    const run = horizontal < 1e-12 ? 0 : horizontal * cut;
    const fall = Math.abs(axis.z) < 1e-12 ? 0 : -axis.z * cut;
    rows.push({
      direction: axis.toArray(),
      run,
      fall,
      grade: run === 0 ? null : (12 * fall) / run,
      slope: fall === 0 ? "level" : fall < 0 ? "rising" : "falling",
      part,
      label,
      state: locks[part],
      heldBy: heldBy === part ? undefined : heldBy,
      exposed,
      sockets,
      cut,
    });
  }
  add(
    "lead",
    p.trap === null ? "Inlet pipe" : "Trap link",
    inletExposure(p),
    p.trap === null ? 1 : 2,
  );
  add("pipe", "Connector", p.gap, 2);
  add("tail", "Outlet pipe", p.tail, 1);
  const sum = (remaining: boolean) =>
    rows.reduce(
      (total, r) => total + (remaining && r.state === "installed" ? 0 : r.cut),
      0,
    );
  return {
    rows,
    total: sum(false),
    remaining: sum(true),
    trap: p.trap,
    angle: p.angle,
    elbow: p.angle === 45 ? "321" : "324",
    rolls: [p.roll, p.turn],
  };
}
const inches = (n: number) => n.toFixed(4) + "″";
export function describeSlope(r: ReturnType<typeof cutPlan>["rows"][number]) {
  return (
    r.slope +
    " · " +
    (r.grade === null ? "vertical" : r.grade.toFixed(4) + " in/ft") +
    "\nFall " +
    inches(r.fall) +
    " · run " +
    inches(r.run)
  );
}
export function cutSheet(session: Session) {
  const plan = cutPlan(session);
  const name: Record<Part, string> = {
    trap: "trap",
    lead: "inlet",
    first: "first elbow",
    pipe: "connector",
    last: "second elbow",
    tail: "outlet pipe",
  };
  return [
    "Accepted assembly · 2″ ABS · Charlotte DC-DWV",
    ...(plan.trap === null
      ? []
      : ["706 X trap · heading " + plan.trap.toFixed(4) + "°"]),
    "2 × " +
      plan.elbow +
      " · " +
      plan.angle +
      "° · rolls " +
      plan.rolls.map((v) => v.toFixed(4) + "°").join(" / "),
    "",
    clockSheet(session),
    "",
    ...plan.rows.map(
      (r) =>
        r.label +
        " · " +
        (r.heldBy
          ? "held by " + name[r.heldBy]
          : r.state === "pin"
            ? "pinned"
            : r.state) +
        "\n" +
        inches(r.exposed) +
        " + " +
        r.sockets +
        " × " +
        inches(DEPTH) +
        " = " +
        inches(r.cut) +
        "\n" +
        describeSlope(r),
    ),
    "",
    "All pipe · " + inches(plan.total),
    "Remaining · " + inches(plan.remaining),
    "Fall from inlet to outlet over each straight cut. Negative means rising. No grade compliance check.",
    "Only installed pipe is excluded. Full socket insertion assumed. No waste or saw allowance. Verify parts, access and field dimensions before cutting.",
  ].join("\n");
}

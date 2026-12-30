import { Vector3 as V } from "three";
import { inspectBore } from "../shower/opening";
import { PIPE_OD } from "../data/fittings";
import { type Receiver } from "./receiver";
import { type Dimensions } from "./fall-budget";
import {
  axes,
  probeReturn,
  assemble,
  recenter,
  type Side,
  type ReturnPlan,
} from "./bay-return";

export type Scenario = "entered" | "centers" | "wider";
export type Feed = Pick<ReturnPlan["pipes"]["feed"], "a" | "b">;
export type Setting = {
  scenario: Scenario;
  side: Side;
  source: Dimensions;
  cut: number;
  station: number;
  hold?: Feed;
};
export const defaults: Setting = {
  scenario: "entered",
  side: 1,
  source: "print",
  cut: 2,
  station: 24,
};
const turns = (s: Receiver) => axes(s, 1, "print");
// Freeze one comparison profile for every cut, pin, dimension choice
// and tie-in. Moving a control never chases the pipe with the bore.
export function hypothetical(r: Receiver, scenario: Scenario) {
  if (scenario === "entered") return r;
  const draft = assemble(r, turns(r), 2, 24);
  const moved = recenter(r, draft);
  if (scenario === "wider")
    moved.section.gates.forEach((q) => (q.diameter += 1 / 16));
  return moved;
}
export function clearance(r: Receiver, plan: ReturnPlan) {
  const swap = (a: V) => new V(a.y, a.x, a.z);
  const rows = r.section.gates.map((h) => {
    const result = inspectBore(
      {
        id: "J" + h.index,
        center: { x: -h.depth, y: h.x, z: r.boresZ },
        diameterIn: h.diameter,
      },
      r.section.width,
      swap(plan.entry),
      swap(plan.axes.u),
      PIPE_OD[2],
      0.125,
    );
    return {
      index: h.index,
      gap: result.radialGap,
      extra: result.diameterMargin,
      diameter: result.required,
    };
  });
  const gap = Math.min(...rows.map((h) => h.gap));
  const extra = Math.min(...rows.map((h) => h.extra));
  return { rows, gap, extra };
}
export function feedError(actual: Feed, pin: Feed) {
  return Math.max(actual.a.distanceTo(pin.a), actual.b.distanceTo(pin.b));
}
export function connection(original: Receiver, opts: Setting) {
  const r = hypothetical(original, opts.scenario);
  const k = axes(r, opts.side, opts.source);
  const first = opts.hold;
  const t = opts.station;
  // Recover the required link cut from the end of the pin, then verify
  // both endpoints. A plan is never silently moved to match just one end.
  const cut = first
    ? (k.side * (r.main.x - first.b.x - 3.25 * k.u.x) * -Math.sign(k.u.x)) /
        k.bx -
      1.5 -
      k.C
    : opts.cut;
  const potential = probeReturn(
    r,
    opts.side,
    opts.source,
    { lo: 1.5, hi: 12 },
    t,
  );
  const validCut = cut >= 1.5 - 1e-9 && cut <= 12 + 1e-9;
  const plan = assemble(r, k, validCut ? cut : opts.cut, t);
  const error = first ? feedError(plan.pipes.feed, first) : 0;
  const pinOK = !first || (validCut && error < 1e-8);
  const screen = clearance(r, plan);
  const reason = !pinOK
    ? "pin"
    : plan.hub < 0
      ? "turn"
      : !potential.mechanical ||
          plan.cut < potential.mechanical.lo - 1e-9 ||
          plan.cut > potential.mechanical.hi + 1e-9
        ? "space"
        : screen.gap < 0
          ? "wood"
          : !plan.accepted
            ? "screen"
            : screen.extra < 0
              ? "allowance"
              : "clear";
  const status = {
    pin: "Held pipe would move",
    turn: "First turn misses",
    space: "Insufficient pipe length",
    wood: "Pipe hits wood",
    screen: "Needs closer inspection",
    allowance: "Pipe clears · allowance short",
    clear: "Opening checks pass",
  }[reason];
  const exportable = reason === "clear" || reason === "allowance";
  const draw = reason !== "pin" && reason !== "turn" && reason !== "space";
  return {
    site: r,
    k,
    opts,
    plan,
    cut,
    error,
    pinOK,
    screen,
    reason,
    status,
    exportable,
    draw,
    window: potential.window,
    mechanical: potential.mechanical,
  };
}
export type Connection = ReturnType<typeof connection>;
export function packet(q: Connection) {
  const a = q.plan;
  if (!q.exportable) throw Error("No replayable path");
  return {
    scope:
      "Rigid centerline and openings only. No installation, body or code claim.",
    scenario: q.opts.scenario,
    site: q.site,
    source: a.source,
    side: a.side,
    station: a.station,
    lengths: Object.values(a.pipes).map((p) => p.length),
    inlet: a.pipes.feed.a,
    screen: q.screen,
    hold: q.opts.hold,
    pipes: a.pipes,
  };
}

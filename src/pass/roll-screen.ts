import {
  add,
  sub,
  mul,
  div,
  neg,
  sqrt,
  real as R,
  square,
  zero,
  one,
  bound,
  unit,
  lower,
  ray,
  type I,
} from "../bay/bounds";
import { tee } from "./vent";
import { checkReverse, reverse, type Reverse, type WallEntry } from "./reverse";

const min = (a: I, b: I) => bound(lower(a.lo, b.lo), lower(a.hi, b.hi));
const max = (a: I, b: I) => neg(min(neg(a), neg(b)));
const sum = (...terms: I[]) => terms.reduce(add);
const half = (a: I) => mul(R(0.5), a);
const hypot1 = (a: I) => sqrt(add(one, square(a)));
const deg = (u: bigint) =>
  (Math.atan(Number(u) / Number(unit)) * 180) / Math.PI;

// Parameterize the full turn by u = tan(roll) in [-1,1]. The takeoff
// slopes in X and Z are affine in u. Use the actual inputs, without
// rounding any of the intermediate port frames to the displayed angles.
export function armFrame(
  h: Reverse,
  span: I = R(h.choice.span),
  tail: I = R(h.choice.tail),
) {
  if (h.mode !== "pair") throw Error("Bounds require the 326 inlet pair");
  const { settings: a, r } = h,
    { section: p, main: m } = r;
  const hand = R(Math.sign(m.x - p.extent.shower)),
    side = R(a.side);
  const g = div(one, R(48)),
    c = div(one, hypot1(g)),
    s = mul(c, g);
  const bz = neg(mul(s, g)),
    bx = mul(hand, sqrt(sub(square(c), square(bz))));
  const hx = div(mul(R(2), mul(bx, bz)), square(c)),
    hz = sub(mul(R(2), square(square(g))), one);
  const wx = mul(c, hx),
    wz = mul(c, hz);
  const ax = mul(hand, hz),
    az = neg(mul(hand, hx));
  const { x: ct, z: st } = ray(1);
  const mz = neg(div(mul(ct, s), add(one, c))),
    mx = neg(mul(side, sqrt(sub(square(st), square(mz)))));
  const hub = R(a.source === "print" ? 11 / 16 : 0.69),
    reach = R(a.source === "print" ? 6.59375 : 6.81);
  const offset = add(mul(mz, add(hub, R(1.5))), s);
  const lateral = mul(mx, add(hub, R(1.5)));
  const refX = sum(
    R(p.extent.shower),
    mul(offset, hx),
    mul(lateral, ax),
    mul(reach, wx),
  );
  const refZ = sum(
    R(r.fixtureZ!),
    mul(offset, hz),
    mul(lateral, az),
    mul(reach, wz),
  );
  const run = sum(R(tee.outlet), tail, R(3.25));
  const farX = sum(refX, mul(run, wx), mul(span, bx)),
    farZ = sum(refZ, mul(run, wz), mul(span, bz));
  const diagZ = div(sub(ray(2).x, square(s)), c);
  const diagX = sqrt(sub(square(c), square(diagZ)));
  // Cancelling the common longitudinal fall removes the wye station.
  // Only the diagonal's excess drop over that projection remains.
  const lost = div(sub(s, mul(g, diagZ)), diagX);
  const tap0 = sum(
    R(m.depth),
    mul(g, sub(farZ, R(m.z))),
    neg(mul(lost, mul(hand, sub(R(m.x), farX)))),
    neg(mul(s, add(run, span))),
  );
  const rate = sum(mul(g, wz), mul(lost, mul(hand, wx)));
  return {
    refX,
    refZ,
    wx,
    wz,
    c,
    s,
    hand,
    hx,
    hz,
    ax,
    az,
    hub,
    reach,
    ct,
    farX,
    tap0,
    rate,
  };
}
export function armBounds(
  h: Reverse,
  entry: WallEntry,
  span: I = R(h.choice.span),
) {
  const { settings: a, r, low } = h,
    { section: p, main: m } = r;
  const { bay } = low;
  const {
    refX,
    refZ,
    wx,
    wz,
    c,
    s,
    hand,
    hx,
    hz,
    ax,
    az,
    hub,
    reach,
    ct,
    farX,
    tap0,
    rate,
  } = armFrame(h, span);
  const slab = add(R(a.deck), R(bay.plate)),
    height = half(slab),
    top = add(R(a.deck), R(12));
  const hole = half(R(low.hole)),
    post = half(R(bay.studWidth)),
    face = R(low.wall.face);
  const toStud = (x: I, y: I) =>
    sub(
      bay.studs
        .map((n) => max(zero, max(sub(min(x, y), R(n)), sub(R(n), max(x, y)))))
        .reduce(min),
      post,
    );
  const inWall = (x: I, y: I) => min(min(x, y), sub(face, max(x, y)));
  const inBay = (x: I) =>
    sub(
      min(mul(hand, sub(R(p.gates[0].x), x)), mul(hand, sub(x, R(bay.far)))),
      half(R(p.width)),
    );
  return (u: I) => {
    const xRate = div(add(mul(s, hx), mul(ax, u)), c),
      zRate = div(add(mul(s, hz), mul(az, u)), c);
    const arm = div(
      sum(sub(refZ, R(low.z)), mul(zRate, add(height, tap0))),
      neg(add(wz, mul(zRate, rate))),
    );
    const depth = add(tap0, mul(rate, arm));
    const x = add(refX, mul(wx, arm));
    const asc = div(c, hypot1(u));
    const runPlan = sqrt(sub(one, square(asc)));
    const atX = (y: I) => add(x, mul(xRate, add(y, depth)));
    const f = atX(zero),
      mid = atX(height),
      start = atX(slab),
      tip = atX(top);
    const z = (y: I) => add(R(low.z), mul(zRate, sub(y, height)));
    const fx = hypot1(xRate),
      fz = hypot1(zRate);
    const branch = add(R(tee.branch), R(tee.insert));
    const endX = add(x, mul(xRate, mul(asc, branch)));
    const returnX = add(farX, mul(wx, arm));
    const boreRadius =
      entry === "angled"
        ? R(0.95)
        : div(add(R(0.95), mul(height, runPlan)), asc);
    return {
      // A reversal of the lateral direction would invalidate this branch
      // of the affine equation. Its side is fixed by the family definition.
      direction: mul(hand, sub(R(m.x), add(farX, mul(wx, arm)))),
      next: sub(
        min(
          mul(hand, sub(returnX, R(p.gates[0].x))),
          mul(hand, sub(R(p.gates[1].x), returnX)),
        ),
        add(half(R(p.width)), R(1.5)),
      ),
      rise: sub(asc, runPlan),
      stud: sub(toStud(start, tip), mul(R(0.95), fx)),
      seat:
        entry === "angled"
          ? sub(toStud(start, start), mul(hole, fx))
          : sub(toStud(mid, mid), hole),
      wall: sub(inWall(z(slab), z(top)), mul(R(0.95), fz)),
      edge:
        entry === "angled"
          ? sub(inWall(z(zero), z(slab)), mul(hole, fz))
          : sub(inWall(R(low.z), R(low.z)), hole),
      bore: sub(hole, boreRadius),
      // Backtrack to the trap corner, then one inch down its pitched
      // inlet, and up the shared 326 axis to the first virtual corner.
      lip: sub(
        add(depth, c),
        sum(mul(s, add(arm, reach)), mul(ct, add(hub, R(1.5))), hub, R(0.75)),
      ),
      hub: sub(depth, sum(mul(asc, branch), mul(R(1.25), runPlan))),
      bay: sub(min(inBay(x), min(inBay(endX), inBay(f))), R(1.25)),
      // At the deck the tilted vent projects a larger half-width than
      // the pipe radius. The cylindrical envelope must also fit there.
      deck: sub(inBay(f), mul(R(0.95), fx)),
    };
  };
}
export type Reason = keyof ReturnType<ReturnType<typeof armBounds>>;
export type Slice = {
  a: bigint;
  b: bigint;
  state: "blocked" | "clear" | "unknown";
  reason?: Reason;
};
export const angles = (s: Slice) => [deg(s.a), deg(s.b)] as const;

// "clear" covers the takeoff tests only. It is never a route verdict.
export function rollScreen(
  h: Reverse,
  entry: WallEntry,
  budget = 4096,
  depth = 18,
  reserve = 0,
) {
  if (
    !Number.isInteger(depth) ||
    depth < 0 ||
    depth > 30 ||
    !Number.isInteger(budget) ||
    budget < 0 ||
    budget > 65536
  )
    throw Error("Invalid screen budget");
  if (!(reserve >= 0 && reserve <= 1)) throw Error("Invalid clearance reserve");
  const threshold = R(reserve);
  const test = armBounds(h, entry);
  const cells: Slice[] = [];
  let visits = 0,
    stopped = false;
  function visit(a: bigint, b: bigint, left: number) {
    if (visits >= budget) {
      cells.push({ a, b, state: "unknown" });
      stopped = true;
      return;
    }
    visits++;
    const gaps = test(bound(a, b));
    for (const k of marginKeys) gaps[k] = sub(gaps[k], threshold);
    const reason = (Object.keys(gaps) as Reason[]).find((k) => gaps[k].hi < 0n);
    if (reason) cells.push({ a, b, state: "blocked", reason });
    else if (Object.values(gaps).every((x) => x.lo >= 0n))
      cells.push({ a, b, state: "clear" });
    else if (!left) cells.push({ a, b, state: "unknown" });
    else {
      const mid = (a + b) / 2n;
      visit(a, mid, left - 1);
      visit(mid, b, left - 1);
    }
  }
  visit(-unit, unit, depth);
  const bands: Slice[] = [];
  for (const cell of cells) {
    const last = bands.at(-1);
    if (last && last.state === cell.state && last.reason === cell.reason)
      last.b = cell.b;
    else bands.push({ ...cell });
  }
  return { bands, cells, visits, stopped };
}
export const marginKeys = ["lip", "hub", "stud", "seat", "edge"] as const;
export type MarginKey = (typeof marginKeys)[number];
export function margins(t: ReturnType<typeof checkReverse>) {
  const gap = {
    lip: t.h.lip,
    hub: t.h.ventTop,
    stud: t.stud,
    seat: t.studSeat,
    edge: t.edge,
  };
  const limiting = marginKeys.reduce((a, b) => (gap[a] <= gap[b] ? a : b));
  return { gap, limiting, min: gap[limiting] };
}

export function discoverRoll(
  h: Reverse,
  entry: WallEntry,
  behind: number,
  budget = 4096,
  reserve = 0,
) {
  const screen = rollScreen(h, entry, budget, 18, reserve);
  function trial(roll: number) {
    return checkReverse(
      reverse(h.r, h.settings, h.low, { ...h.choice, roll }),
      entry,
      behind,
    );
  }
  const marks = Array.from({ length: 19 }, (_, i) => -45 + 5 * i);
  const meets = (t: ReturnType<typeof checkReverse>) =>
    !t.fails.length && margins(t).min >= reserve;
  const coarse = marks.filter((a) => meets(trial(a)));
  const options = screen.bands
    .filter((b) => b.state === "clear")
    .map((b) => {
      const [lo, hi] = angles(b);
      const center = (lo + hi) / 2;
      const result = trial(center);
      return { lo, hi, center, result };
    });
  const witnesses = options.filter((o) => meets(o.result));
  const excluded = screen.bands.every((b) => b.state === "blocked");
  if (excluded && coarse.length) throw Error("Roll bounds contradict replay");
  return { ...screen, options, witnesses, coarse, excluded };
}

// A comparison is a new dry assembly. Recompute every cut from the
// same job with only the side, dimensional reference and angle varied.
export function compareMargin(
  t: ReturnType<typeof checkReverse>,
  reserve: number,
) {
  const { h, entry, behind } = t;
  return (["table", "print"] as const).flatMap((source) =>
    ([-1, 1] as const).map((side) => {
      const base = reverse(h.r, { ...h.settings, source, side }, h.low, {
        ...h.choice,
        roll: 0,
      });
      const screen = discoverRoll(base, entry, behind, 4096, reserve);
      const pick = screen.witnesses
        .slice()
        .sort((a, b) => b.hi - b.lo - (a.hi - a.lo))[0];
      return { side, source, pick, screen, reserve };
    }),
  );
}

import { build, fixedBy, RAD, wrap, type Pose } from "./model";
import { recall, type Session } from "./session";
import { setting } from "./setting";
import type { Limits } from "./fall-aim";

type Peak = { roll: number; turn: number; z: number; horizontal: number };
function maximum(a: number, b: number, lo: number, hi: number) {
  const phase = Math.atan2(b, a) / RAD;
  const points = [lo, hi];
  for (const x of [phase - 360, phase, phase + 360])
    if (x >= lo && x <= hi) points.push(x);
  return points;
}
function worst(p: Pose, first: number, second: number) {
  const a = p.angle * RAD,
    c = Math.cos(a);
  const l = p.roll - first,
    r = p.roll + first,
    u = p.turn - second,
    v = p.turn + second;
  const evaluate = (roll: number, turn: number) => {
    roll = first === 0 ? p.roll : wrap(roll);
    turn = second === 0 ? p.turn : wrap(turn);
    const m = build({ ...p, roll, turn });
    return {
      connector: { roll, turn, z: m.v.z, horizontal: Math.hypot(m.v.x, m.v.y) },
      exit: {
        roll,
        turn,
        z: m.axis.z,
        horizontal: Math.hypot(m.axis.x, m.axis.y),
      },
    };
  };
  let { connector, exit } = evaluate(p.roll, p.turn);
  function add(roll: number, turn: number) {
    const next = evaluate(roll, turn);
    if (next.connector.z > connector.z) connector = next.connector;
    if (next.exit.z > exit.z) exit = next.exit;
  }
  // Vertical start: z = -c² - s² cos(t), independent of first angle.
  if (p.trap === null) {
    for (const t of maximum(-1, 0, u, v)) add(p.roll, t);
  } else {
    // Trap: connector z = -s cos(b); exit z = c s (cos(t)-1) cos(b) + s sin(t) sin(b).
    for (const b of maximum(-1, 0, l, r)) add(b, p.turn);
    for (const b of [l, r])
      for (const t of maximum(c * Math.cos(b * RAD), Math.sin(b * RAD), u, v))
        add(b, t);
    // Inside the rectangle d/db=0 implies ±sqrt(1-(c²+s² cos(t))²).
    // Its extrema and the collapsed circle are at multiples of 180°
    // because c² >= s² for both supported families.
    for (const t of [u, v, -360, -180, 0, 180, 360])
      if (t >= u && t <= v)
        for (const b of maximum(
          c * (Math.cos(t * RAD) - 1),
          Math.sin(t * RAD),
          l,
          r,
        ))
          add(b, t);
  }
  return { connector, exit };
}
function describe(peak: Peak, minimum: number) {
  const horizontal = peak.horizontal;
  const rate = horizontal < 1e-10 ? null : (-12 * peak.z) / horizontal;
  return {
    ...peak,
    rate,
    margin: rate === null ? null : rate - minimum,
    meets: peak.z <= -minimum / Math.hypot(12, minimum) + 1e-12,
  };
}
export function fallError(
  s: Session,
  minimum: number,
  first: number,
  second: number,
  limits?: Limits,
  trapError = 0,
) {
  if (
    !Number.isFinite(minimum) ||
    minimum < 0 ||
    ![first, second].every((x) => Number.isFinite(x) && x >= 0 && x <= 180)
  )
    throw Error("Use a nonnegative fall and roll errors from 0° to 180°.");
  const firstHeld = fixedBy(s.locks, "first"),
    secondHeld = fixedBy(s.locks, "last");
  if (firstHeld) first = 0;
  if (secondHeld) second = 0;
  const peaks = worst(s.pose, first, second);
  const nominal = worst(s.pose, 0, 0);
  const end = limits
    ? setting(
        s,
        recall(s),
        limits.position,
        limits.direction,
        first,
        second,
        512,
        trapError,
      )
    : undefined;
  return {
    minimum,
    first,
    second,
    firstHeld,
    secondHeld,
    connector: describe(peaks.connector, minimum),
    exit: describe(peaks.exit, minimum),
    nominal: {
      connector: describe(nominal.connector, minimum),
      exit: describe(nominal.exit, minimum),
    },
    end,
  };
}

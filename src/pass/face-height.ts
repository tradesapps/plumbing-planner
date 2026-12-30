import { depthTrade, lowReturn, parts, type Low } from "./low";
export type FaceSpan = {
  trap: number;
  turn: number;
  trapError: number;
  turnError: number;
};

// Read vertically in the installed orientation. Both references are
// centers of the outside socket faces. No measurement to a hidden stop.
export function nominalFaces(b: Low) {
  const {
    body,
    trial: { q },
  } = b.a.base;
  const trap = body.B * q.cf + body.radius - 0.75 * q.sf;
  const turn = (parts.knee + parts.lip) * (q.cf + q.sf) + parts.envelope * q.sf;
  return { trap, turn, trapError: 0, turnError: 0 };
}

export function faceCheck(b: Low, v: FaceSpan, reserve = 0) {
  if (
    !Object.values(v).every(Number.isFinite) ||
    !Number.isFinite(reserve) ||
    !(
      reserve >= 0 &&
      v.trapError >= 0 &&
      v.turnError >= 0 &&
      v.trap > v.trapError &&
      v.turn > v.turnError
    )
  )
    throw Error("Use positive face spans and smaller, nonnegative errors.");
  const { q } = b.a.base.trial;
  const { scale, shoulder, cost } = depthTrade(b);
  const cap = b.a.base.body.height;
  const depthAt = (pitch: number) =>
    -lowReturn(b.a.r, { ...b.a.settings, pitch }, b.low).a.base.trial.shoulder
      .y;
  const least = depthAt(1),
    most = depthAt(0.25);
  const trapLip = 0.75 * q.sf;
  const turnLip = (parts.knee + parts.lip) * q.sf;
  // Outlet depth decreases monotonically as the diagonal steepens.
  function invert(depth: number) {
    if (depth >= most) return 0.25;
    if (depth <= least) return 1;
    let lo = 0.25,
      hi = 1;
    for (let i = 0; i < 46; i++) {
      const m = (lo + hi) / 2;
      if (depthAt(m) > depth) lo = m;
      else hi = m;
    }
    return (lo + hi) / 2;
  }
  function limit(sign: number) {
    const trap = v.trap + sign * v.trapError,
      turn = v.turn + sign * v.turnError;
    const min = Math.max(least, (cost + turn - turnLip + reserve) / scale);
    const max = Math.min(most, cap - trapLip - trap - reserve);
    const trapGap = cap - shoulder - trapLip - trap;
    const hubGap = scale * shoulder - cost + turnLip - turn;
    const window = max < min ? null : { lo: invert(max), hi: invert(min) };
    return {
      trap,
      turn,
      min,
      max,
      window,
      trapGap,
      hubGap,
      // If the return alone needs more than the deepest reachable point,
      // changing the trap face span cannot rescue it.
      trapLimit: min > most ? null : cap - min - trapLip - reserve,
      held: Math.min(trapGap, hubGap) >= reserve - 1e-9,
    };
  }
  const nominal = limit(0),
    best = limit(-1),
    worst = limit(1);
  const state = (all: boolean, some: boolean): "all" | "some" | "none" =>
    all ? "all" : some ? "some" : "none";
  return {
    nominal,
    best,
    worst,
    locked: state(worst.held, best.held),
    adjustable: state(!!worst.window, !!best.window),
    scale,
    shoulder,
  };
}

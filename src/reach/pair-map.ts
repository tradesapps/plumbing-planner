import { aim, chooseAim } from "./aim";
import { fixedBy, wrap, type Target } from "./model";
import { rollRoom } from "./roll-room";
import { solve } from "./solve";
import type { Session } from "./session";

// Holding the trial first roll constrains the circle calculation to the
// second joint. Never persist the temporary lock, or move a held prefix.
export function firstAt(s: Session, roll: number): Session {
  if (!Number.isFinite(roll) || Math.abs(roll) > 180)
    throw Error("Enter a first roll within ±180°.");
  if (fixedBy(s.locks, "first")) {
    if (roll !== s.pose.roll)
      throw Error("First roll held by the accepted assembly.");
    return s;
  }
  return {
    ...s,
    pose: { ...s.pose, roll },
    locks: { ...s.locks, first: "pin" },
  };
}

export function pairAt(
  s: Session,
  t: Target,
  roll: number,
  position = 1 / 16,
  direction = 1,
) {
  const trial = firstAt(s, roll);
  return aim(trial, t, position, direction);
}

export function choosePair(
  s: Session,
  t: Target,
  roll: number,
  position: number | undefined,
  direction: number | undefined,
  rank: number,
  angle?: number,
) {
  const trial = firstAt(s, roll);
  return chooseAim(trial, t, aim(trial, t, position, direction), rank, angle);
}

export function pairMap(
  s: Session,
  t: Target,
  position = 1 / 16,
  direction = 1,
  step = 2,
) {
  if (!Number.isFinite(step) || step < 0.25 || step > 45)
    throw Error("Choose a first-roll step from 0.25° to 45°.");
  const held = fixedBy(s.locks, "first"),
    blocked = fixedBy(s.locks, "last");
  const at = (roll: number) => pairAt(s, t, roll, position, direction).choices;
  // This validates the goal and both limits even if neither joint can move.
  const current = at(s.pose.roll);
  const rows = new Map<number, ReturnType<typeof at>>();
  if (current.length) rows.set(s.pose.roll, current);
  let tested = 0,
    hits = 0;
  if (!held)
    for (let i = 0; i * step < 360; i++) {
      const roll = i * step - 180;
      tested++;
      const found = at(roll);
      if (found.length) {
        hits++;
        rows.set(roll, found);
      }
    }
  // solve() is allowed to calculate a different gap. Trust only its roll
  // estimate. Rebuild at the original cut lengths before claiming a match.
  const inverse = solve(s.pose, { ...s.locks, trap: "pin" }, t);
  const seed = held
    ? s.pose.roll
    : inverse.status === "fit"
      ? inverse.pose.roll
      : undefined;
  if (seed !== undefined && !blocked) {
    const found = at(seed);
    if (found.length) rows.set(seed, found);
  }
  const sorted = () =>
    [...rows.values()]
      .flat()
      .sort((a, b) => a.distance - b.distance || a.degrees - b.degrees);
  const center = sorted()[0];
  let localStep: number | undefined;
  if (center && !held) {
    const room = rollRoom({ ...s, pose: center.pose }, position, direction);
    const width = room.joints.find((j) => j.part === "first")?.range ?? 0;
    if (width > 1e-9) {
      localStep = Math.min(step, width / 10);
      for (let j = -24; j <= 24; j++) {
        if (!j) continue;
        const roll = wrap(center.pose.roll + j * localStep);
        if (rows.has(roll)) continue;
        const found = at(roll);
        if (found.length) rows.set(roll, found);
      }
    }
  }
  const fits = sorted();
  const exact = fits.find((f) => f.distance <= 1e-9 && f.degrees <= 1e-8);
  const best = exact ?? fits[0];
  return {
    position,
    direction,
    step,
    tested,
    hits,
    localStep,
    held,
    blocked,
    coverage: blocked
      ? "locked"
      : held
        ? "held first roll"
        : "sampled · unresolved",
    exact: exact?.pose,
    recommended: best?.pose,
    rows: [...rows]
      .sort(([a], [b]) => a - b)
      .map(([roll, choices]) => ({ roll, spans: choices.map((c) => c.span) })),
  };
}

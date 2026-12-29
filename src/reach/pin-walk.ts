import { sideMap, targetPlane, type Offset } from "./side-map";
import { heldCuts } from "./held-cuts";
import { pinTravel } from "./pin-travel";
import { Vector3 } from "three";
import example from "../../examples/two-guarded-marks.json";
import { read, type Session } from "./session";
import { twoMarks } from "./two-marks";
import { twoError } from "./two-error";
import { heldMarks } from "./two-guarded-marks";
import { keptTurns } from "./kept-turns";
import { placeOutlet, type PlaceOutlet } from "./outlet-proposal";
import { build } from "./model";

export const pinStart = () => read(JSON.stringify(example.start));
const {
  type: _,
  errors,
  minConnector,
  maxConnector,
  ...target
} = example.commands[0];
const stock = { minConnector, maxConnector };
export const pinLimits = { ...stock, ...target };
export const pinPairs = () => {
  const s = pinStart();
  const { rows, best } = twoMarks(s, target.point, pinLimits);
  if (!best) throw Error("Expected a nominal tape pair.");
  return rows
    .flatMap((row) =>
      Array.from({ length: row.count }, (_, i) => {
        const connector = row.connector,
          cut = row.first + i / 16,
          pose = { ...best.pose, gap: connector - 1.5, tail: cut - 0.75 };
        const check = twoError(s, target.point, pinLimits, pose, errors);
        const miss = build(pose).point.distanceTo(new Vector3(...target.point));
        const cmd: PlaceOutlet = {
          type: "placeTwo",
          ...pinLimits,
          turn: pose.turn,
          connector,
          cut,
          errors,
          pin: "pipe",
        };
        return { connector, cut, pose, miss, check, cmd };
      }),
    )
    .sort((a, b) => a.miss - b.miss);
};
function axialPoint(ticks: number) {
  if (!Number.isFinite(ticks) || ticks < -96 || ticks > 128)
    throw Error("Choose a move between −3 and +4 inches.");
  const direction = new Vector3(...target.axis).normalize();
  return new Vector3(...target.point)
    .addScaledVector(direction, ticks / 32)
    .toArray();
}
export function shiftOutlet(s: Session, ticks: number) {
  const point = axialPoint(ticks);
  const result = heldMarks(s, point, pinLimits, errors);
  const connector = build(s.pose).cut;
  const best = result.best;
  if (!best?.range.covered)
    return {
      point,
      connector,
      cut: best?.fit.outlet,
      check: best?.range,
      reason: result.failure,
      pose: best?.fit.pose ?? s.pose,
      cmd: null,
      turns: [],
    };
  const cut = best.fit.outlet;
  const { turns, best: nearest } = keptTurns(
    s,
    point,
    pinLimits,
    connector,
    cut,
    errors,
  );
  if (!nearest) throw Error("Covered outlet turn could not be replayed.");
  const pose = nearest.pose;
  const cmd: PlaceOutlet = {
    type: "placeOutlet",
    ...target,
    point,
    cut,
    turn: pose.turn,
    held: { ...stock, connector, errors },
  };
  return {
    point,
    connector,
    pose,
    cut,
    check: nearest.range,
    reason: null,
    cmd,
    turns,
  };
}
// Save only the decisions. The example starts from a known installed prefix
// and every accepted command must still pass the same checks on reload.
export function fineOutlet(s: Session, ticks: number) {
  const nominal = shiftOutlet(s, ticks);
  if (nominal.cmd) return null;
  const { point, connector } = nominal;
  const result = heldCuts(s, point, pinLimits, errors);
  if (!result.choice) return null;
  const { pose, cut, cmd, range } = result.choice;
  const { turns } = keptTurns(s, point, pinLimits, connector, cut, errors);
  return {
    point,
    pose,
    cut,
    cmd,
    check: range,
    turns,
    span: result.span!,
    denominator: result.denominator,
  };
}
export function sideways(s: Session, offset: Offset, ticks = 0) {
  if (
    !Array.isArray(offset) ||
    offset.length !== 2 ||
    !offset.every((x) => Number.isFinite(x) && Math.abs(x) <= 0.1)
  )
    throw Error("Use offsets within 0.1 inch.");
  return targetPlane(s, axialPoint(ticks), pinLimits, errors).probe(offset);
}
export function sidewaysMap(s: Session, ticks = 0) {
  return sideMap(s, axialPoint(ticks), pinLimits, errors, 0.005, 20, [0, 0]);
}
export function replayWalk(steps: number[], fine = false, side?: Offset) {
  if (side !== undefined && (fine || steps.length !== 2))
    throw Error("Use only the selected plane and two offsets.");
  if (!Array.isArray(steps) || steps.length > 2 || (fine && steps.length !== 2))
    throw Error("Choose a pair, then an outlet.");
  const start = pinStart(),
    commands: PlaceOutlet[] = [];
  let s = start;
  if (steps.length) {
    const choice = Number.isInteger(steps[0])
      ? pinPairs()[steps[0]]
      : undefined;
    if (!choice?.check.covered) throw Error("Choose a pair with spare stock.");
    commands.push(choice.cmd);
    s = placeOutlet(s, choice.cmd);
    if (side !== undefined) {
      const result = sideways(s, side, steps[1]);
      if (!result.choice || (!steps[1] && !side.some(Boolean)))
        throw Error("Choose a covered move.");
      commands.push(result.choice.cmd);
      s = placeOutlet(s, result.choice.cmd);
    } else if (steps.length === 2) {
      if (
        !Number.isInteger(steps[1]) &&
        !walkTravel(s)
          .union.flat()
          .some((x) => x * 32 === steps[1])
      )
        throw Error("Expected a slider stop or a verified travel boundary.");
      const second = fine ? fineOutlet(s, steps[1]) : shiftOutlet(s, steps[1]);
      if (!second?.cmd) throw Error("No covered outlet mark for this move.");
      commands.push(second.cmd);
      s = placeOutlet(s, second.cmd);
    }
  }
  return { s, replay: { start, commands } };
}

export function walkTravel(s: Session) {
  return pinTravel(s, target.point, pinLimits, errors, [-3, 4], 0);
}

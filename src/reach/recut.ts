import { connectorTurn, tryConnectorTurn } from "./connector-turn";
import { build, DEPTH, RAD, wrap } from "./model";
import { adopt, recall, type Session } from "./session";
import { ticks } from "./wrap-pairs";
import { exampleLimits } from "./grid-example";

export function recutOptions(s: Session) {
  const { limits, minimum, second, division, connector } = exampleLimits;
  const request = {
    limits,
    minimum,
    error: second,
    saw: 1 / 32,
    maxCut: build(s.pose).cut,
  };
  const best = connectorTurn(s, request);
  const marks = ticks(s, "last", connector, division).rows;
  const choices: { cut: number; turn: number; inches: number }[] = [];
  let tested = 0,
    unverified = 0;
  for (
    let tick = Math.floor((request.maxCut - request.saw) * division);
    tick / division >= 2 * DEPTH + request.saw;
    tick--
  ) {
    const cut = tick / division;
    const { intervals } = connectorTurn(s, { ...request, cut });
    for (const { angle: turn, inches } of marks) {
      tested++;
      if (!intervals.some(([a, b]) => turn >= a && turn <= b)) continue;
      try {
        tryConnectorTurn(s, { ...request, cut }, turn);
        choices.push({ cut, turn, inches: inches! });
      } catch {
        // Preserve an unresolved eligibility count. Never apply on bounds alone.
        unverified++;
      }
    }
  }
  const change = (turn: number) => Math.abs(wrap(turn - s.pose.turn));
  choices.sort(
    (a, b) =>
      b.cut - a.cut || change(a.turn) - change(b.turn) || a.turn - b.turn,
  );
  const i = best.choices.findIndex((c) => c.verified);
  const fine =
    choices.length === 0 && i >= 0 && best.status === "verified"
      ? continuousChoice(s, best.choices[i].pose, best.intervals[i], division)
      : undefined;
  return {
    fine,
    source: s,
    request,
    choices,
    tested,
    unverified,
    continuous: best.status,
  };
}
function continuousChoice(
  s: Session,
  pose: Session["pose"],
  span: [number, number],
  division: number,
) {
  const cut = build(pose).cut;
  const roundedCut = Math.round(cut * division) / division;
  const turn = wrap(Math.round(pose.turn / 3) * 3);
  const atMark = build({ ...pose, gap: roundedCut - 2 * DEPTH, turn });
  const target = recall(s);
  const distance = atMark.point.distanceTo(target.point),
    degrees = atMark.axis.angleTo(target.axis) / RAD;
  const { limits } = exampleLimits;
  const reason =
    degrees > limits.direction + 1e-9
      ? "direction"
      : distance > limits.position + 1e-9
        ? "position"
        : undefined;
  return {
    cut,
    turn: pose.turn,
    span,
    rounded: { cut: roundedCut, turn, distance, degrees, reason },
  };
}
export type Recuts = ReturnType<typeof recutOptions>;
export function recutAt(s: Session, list: Recuts, index: number) {
  const row = list.choices[index] ?? (index === 0 ? list.fine : undefined);
  if (list.source !== s || !row)
    throw Error("Refresh the connector cut choices.");
  const next = tryConnectorTurn(
    s,
    list.fine ? list.request : { ...list.request, cut: row.cut },
    row.turn,
  );
  return adopt(s, next);
}

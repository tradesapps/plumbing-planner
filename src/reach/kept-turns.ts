import { Vector3 } from "three";
import { circleWindow } from "./aim";
import { intersect, seam } from "./fall-band";
import { inset } from "./fall-range";
import { build, fixedBy, wrap, DEPTH } from "./model";
import type { Session } from "./session";
import { twoGeometry, type TwoRequest } from "./two-cuts";
import { validateErrors, twoError, heldError, type Errors } from "./two-error";
import type { Span } from "./segment";

// A fixed roll makes the endpoint affine in both cuts. Testing all four
// corners against a convex position ball covers every intermediate length.
export function keptTurns(
  s: Session,
  point: number[],
  r: TwoRequest,
  connector: number,
  cut: number,
  e: Errors,
  prefer = s.pose.turn,
) {
  validateErrors(e);
  if (
    ![connector, cut, prefer].every(Number.isFinite) ||
    Math.abs(prefer) > 180
  )
    throw Error(
      "Use both cut lengths and a preferred roll from −180° to 180°.",
    );
  const held = !!fixedBy(s.locks, "pipe");
  if (fixedBy(s.locks, "last")) throw Error("The last bend is held.");
  if (held && connector !== build(s.pose).cut)
    throw Error("Keep the exact held connector.");
  const g = twoGeometry(s, point, r);
  const none = (failure: string) => ({
    turns: [] as Span[],
    failure,
    best: null,
  });
  if (g.failure) return none(g.failure);
  if (
    connector - e.connector < r.minConnector - 1e-12 ||
    connector + e.connector > r.maxConnector + 1e-12 ||
    cut - e.outlet < r.minCut - 1e-12 ||
    cut + e.outlet > r.maxCut + 1e-12
  )
    return none("cut errors exceed stock");
  const pose = {
    ...s.pose,
    gap: held ? s.pose.gap : connector - 2 * DEPTH,
    tail: cut - DEPTH,
  };
  const goal = new Vector3(...point);
  let allowed = g.domain.turns;
  for (const a of new Set([-e.connector, e.connector]))
    for (const b of new Set([-e.outlet, e.outlet])) {
      const pos = circleWindow(
        (turn) =>
          build({ ...pose, gap: pose.gap + a, tail: pose.tail + b, turn })
            .point,
        goal,
        r.tolerance,
      );
      allowed = intersect(allowed, seam(pos?.spans ?? []));
      if (!allowed.length) return none("no turn for these cuts and saw limits");
    }
  const turns = inset(allowed, e.turn, 1e-10);
  if (!turns.length) return none("roll error consumes the available range");
  const turn = turns
    .map(([a, b]) => Math.max(a, Math.min(b, prefer)))
    .concat(turns.flat())
    .sort((x, y) => Math.abs(wrap(x - prefer)) - Math.abs(wrap(y - prefer)))[0];
  const chosen = { ...pose, turn };
  const range = (held ? heldError : twoError)(s, point, r, chosen, e);
  if (!range.covered) throw Error("Turn boundary did not replay.");
  return {
    turns,
    failure: null,
    best: { pose: chosen, range, change: wrap(turn - prefer) },
  };
}

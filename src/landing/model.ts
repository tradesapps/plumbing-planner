import { Vector3 as V } from "three";
import { cut, point } from "../stack/section";
import { radius, extra, shell } from "../stack/studs";
import { bend } from "../stack/access";
export type Terminal = { x: number; y: number; z: number; grade: number };
export type Deck = { x: number; diameter: number };
export type Sign = 1 | -1;
export type Band = { sign: Sign; low: number; high: number };
export const floor = {
  top: 0,
  deck: -0.75,
  base: -12,
  left: 28.75,
  right: 43.25,
};
export const windowX = [32, 40] as const;
export const fixed: Terminal = { x: 36.375, y: -8.75, z: 32, grade: 0.25 };
export const lip = 0.75,
  face = bend + lip;
const down = new V(0, -1, 0);
export function basis(end: Terminal) {
  if (
    ![end.x, end.y, end.z, end.grade].every(Number.isFinite) ||
    end.grade < 0.25 ||
    end.grade > 1 ||
    end.z < 4 ||
    end.z > 72 ||
    end.x < 32 ||
    end.x > 40 ||
    end.y > 0 ||
    end.y < floor.base
  )
    throw Error("Outside the floor trial");
  const g = end.grade / 12,
    axis = new V(0, -g, 1).normalize();
  const a = -axis.y,
    c = Math.SQRT1_2;
  // u·down=u·axis=cos(45°). The positive grade forces a nonzero side component.
  const side = Math.sqrt(a / (1 + a));
  const along = (c * axis.z) / (1 + a);
  const rise = c - g * along;
  return { g, axis, side, along, rise, y0: end.y + end.z * g };
}
// Each ray is linear in distance between the two elbow axis intersections.
// No arbitrary maximum cut or discretization. A plain-pipe deck requires
// the first inlet lip below the deck. Check the fitted shell separately.
export function bands(end: Terminal, deck?: Deck, allowance = true) {
  const { axis, side, along, rise, y0 } = basis(end);
  if (
    deck &&
    (!Number.isFinite(deck.x) ||
      !Number.isFinite(deck.diameter) ||
      deck.diameter <= 0)
  )
    throw Error("Invalid opening");
  const room = deck ? deck.diameter / 2 - radius - (allowance ? extra : 0) : 0;
  const minX = deck ? Math.max(windowX[0], deck.x - room) : windowX[0];
  const maxX = deck ? Math.min(windowX[1], deck.x + room) : windowX[1];
  const through = 2 * face;
  const top = (floor.deck - face - y0) / rise;
  const tail = (end.z - axis.z * face) / along;
  const maxD = Math.min(top, tail);
  const list: Band[] = [];
  for (const sign of [-1, 1] as const) {
    const low = Math.max(
      minX,
      sign === 1 ? end.x - maxD * side : end.x + through * side,
    );
    const high = Math.min(
      maxX,
      sign === 1 ? end.x - through * side : end.x + maxD * side,
    );
    if (maxD >= through && low <= high) list.push({ sign, low, high });
  }
  return { list, through, top, tail, maxD, room, minX, maxX, side };
}
export function landing(end: Terminal, start: V, deck?: Deck) {
  const { axis, g, along, side, y0, rise } = basis(end);
  if (
    start.z !== 0 ||
    start.x < windowX[0] ||
    start.x > windowX[1] ||
    start.y < 2.25
  )
    throw Error("Outside the wall trial");
  const span = bands(end, deck, false);
  const delta = end.x - start.x,
    D = Math.abs(delta) / side,
    sign: Sign = delta < 0 ? -1 : 1;
  const middle = new V(sign * side, -Math.SQRT1_2, along);
  const first = new V(start.x, y0 + D * rise, 0);
  const last = point(first, middle, D);
  const target = new V(end.x, end.y, end.z);
  const drop = cut(start, point(first, down, -bend), down, 2 * lip);
  const link = cut(
    point(first, middle, bend),
    point(last, middle, -bend),
    middle,
    2 * lip,
  );
  const outlet = cut(point(last, axis, bend), target, axis, lip);
  const deckGap = floor.deck - first.y - face;
  const wood = deck ? span.room - Math.abs(start.x - deck.x) : null;
  const deckCenter = deck?.x ?? start.x;
  const floorGap = Math.min(
    last.y - floor.base - shell * axis.z + face * axis.y,
    end.y - floor.base - radius * axis.z,
  );
  const sideGap = Math.min(start.x, end.x) - floor.left - shell;
  const sideGap2 = floor.right - Math.max(start.x, end.x) - shell;
  const issue =
    link.exposed < -1e-9
      ? "connector"
      : outlet.exposed < -1e-9
        ? "outlet"
        : deckGap < -1e-9
          ? "deck"
          : wood !== null && wood < -1e-9
            ? "wood"
            : floorGap < 0 || Math.min(sideGap, sideGap2) < 0
              ? "envelope"
              : wood !== null && wood < extra - 1e-9
                ? "allowance"
                : "fits";
  return {
    first,
    last,
    middle,
    axis,
    drop,
    link,
    outlet,
    wood,
    floorGap,
    deckGap,
    deckCenter,
    target,
    issue,
    sign,
    D,
    g,
  };
}
export type Fall = ReturnType<typeof landing>;

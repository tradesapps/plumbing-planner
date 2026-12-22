import type { RangeBox, SearchDimension } from "./bounded-search";
import type { Interval } from "./ranges";
import type { PortPoint } from "./port-network-checker";

const EPS = 1e-7;

export interface StationLegs {
  id: string;
  runUp: number;
  runDown: number;
}

export interface StationWindow extends Interval {
  id: string;
  /** Local x separation from the preceding wye, including both hub faces. */
  separation: number;
  preferred: number;
}

/** The adapter aligns +X with the main in plan. There is only one degree
 * of freedom per wye. The other coordinates always follow the fixed pipe. */
export function mainPoint(start: PortPoint, end: PortPoint, x: number): PortPoint {
  const t = (x - start.x) / (end.x - start.x);
  return { x, y: start.y + (end.y - start.y) * t, z: start.z + (end.z - start.z) * t };
}

/** Project fitting lengths from the sloping pipe onto X. Two passes give
 * exact marginal intervals for an ordered chain, including after a split.
 * The separation relation still applies when choosing the actual stations. */
export function stationWindows(start: PortPoint, end: PortPoint, legs: StationLegs[],
  preferred: number[], box?: RangeBox): StationWindow[] | undefined {
  const dx = end.x - start.x;
  if (!(dx > EPS)) return;
  const scale = dx / Math.hypot(dx, end.y - start.y, end.z - start.z);
  const slots: StationWindow[] = [];
  let left = start.x;
  for (const [i, leg] of legs.entries()) {
    const separation = (leg.runUp + (legs[i - 1]?.runDown ?? 0)) * scale;
    const cell = box?.[`station.${leg.id}.x`];
    if (box && !cell) return;
    const min = Math.max(left + separation, cell?.min ?? start.x);
    slots.push({ id: leg.id, min, max: cell?.max ?? end.x, separation, preferred: preferred[i] });
    left = min;
  }
  let right = end.x - (legs.at(-1)?.runDown ?? 0) * scale;
  for (let i = slots.length - 1; i >= 0; i--) {
    const slot = slots[i];
    slot.max = Math.min(slot.max, right);
    if (slot.min > slot.max + EPS) return;
    slot.max = Math.max(slot.max, slot.min);
    right = slot.max - slot.separation;
  }
  return slots;
}

export function stationDimensions(slots: StationWindow[], origin: number): SearchDimension[] {
  return slots.map(({ id, min, max, preferred, separation }, index) => ({
    id: `station.${id}.x`, phase: "backbone", ranges: [{ min, max }],
    // Singleton stationWindows can round one endpoint up by EPS. Leave
    // tolerance on both faces so this prefilter is never stricter.
    station: { index, minGap: Math.max(0, separation - 2 * EPS) },
    gridOrigin: origin, candidatePoints: [Math.max(min, Math.min(max, preferred))],
  }));
}

/** The fitter receives the live interval after every preceding choice.
 * Try each alternative assembly in turn and re-fit its downstream neighbors.
 * Coarse proposals vary one fitting at a time to avoid an unbudgeted product.
 * Coupled grid tuples are charged separately by the bounded search. */
export function* stationFits(slots: StationWindow[],
  propose: (slot: StationWindow) => Iterable<number>): Generator<Map<string, number>> {
  const selected = new Map<string, number>();
  function* walk(index: number, previous: number, varied: boolean): Generator<Map<string, number>> {
    if (index === slots.length) {
      yield new Map(selected);
      return;
    }
    const slot = slots[index];
    const min = Math.max(slot.min, previous + slot.separation);
    if (min > slot.max + EPS) return;
    const seen = new Set<number>();
    for (const x of propose({ ...slot, min: Math.min(min, slot.max) })) {
      if (!Number.isFinite(x) || x < min - EPS || x > slot.max + EPS || seen.has(x)) continue;
      seen.add(x);
      selected.set(slot.id, x);
      yield* walk(index + 1, x, varied || seen.size > 1);
      if (varied) break;
    }
    selected.delete(slot.id);
  }
  yield* walk(0, -Infinity, false);
}

export function fitStations(slots: StationWindow[], choose: (slot: StationWindow) => number) {
  return stationFits(slots, slot => [choose(slot)]).next().value as Map<string, number> | undefined;
}

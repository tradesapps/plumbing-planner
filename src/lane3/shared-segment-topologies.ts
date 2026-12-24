export type SharedVentMode = "dry" | "wet";

export interface SharedFixtureInput {
  id: string;
  kind: "lavatory" | "water-closet" | "shower" | "clothes-washer";
  outlet?: "wall" | "floor";
  /** Maximum outlet movement allowed by the authored fixture/job input. */
  flexIn?: number;
  /** Original outlet point when this candidate evaluates a priced move. */
  originalDrainOutlet?: { x: number; y: number; z: number };
  /** Authored fixture plan point, retained separately from a wall outlet anchor. */
  planPosition?: { x: number; y: number; z: number };
  drainOutlet: { x: number; y: number; z: number };
  floodRimElevationIn: number;
  sizeIn?: number;
  /** Required diameter for this fixture's dry-air branch; shared headers size separately. */
  ventSizeIn?: number;
  dryVentAllowed?: boolean;
  wetVentAllowed?: boolean;
}

export interface SharedSegmentTopology {
  id: string;
  /** Fixtures enter a downstream trunk in this order. */
  junctionOrder: string[];
  ventModes: Record<string, SharedVentMode>;
}

export interface SharedTopologyEnumeration {
  status: "complete" | "budget_exhausted";
  topologies: SharedSegmentTopology[];
  omittedAtLeast: number;
}

function *permutations<T>(items: T[], prefix: T[] = []): Generator<T[]> {
  if (items.length === 0) { yield prefix; return; }
  for (let index = 0; index < items.length; index++) {
    yield* permutations([...items.slice(0, index), ...items.slice(index + 1)], [...prefix, items[index]]);
  }
}

function *modeAssignments(fixtures: SharedFixtureInput[], order: string[]): Generator<Record<string, SharedVentMode>> {
  const byId = new Map(fixtures.map((fixture) => [fixture.id, fixture]));
  const modes: Record<string, SharedVentMode> = {};
  function *walk(index: number, hasDryUpstream: boolean): Generator<Record<string, SharedVentMode>> {
    if (index === order.length) { yield { ...modes }; return; }
    const fixture = byId.get(order[index])!;
    if (fixture.kind === "clothes-washer" && hasDryUpstream && fixture.wetVentAllowed !== false) {
      modes[fixture.id] = "wet";
      yield* walk(index + 1, hasDryUpstream);
    }
    if (fixture.dryVentAllowed !== false) {
      modes[fixture.id] = "dry";
      yield* walk(index + 1, true);
    }
    // A wet fixture is only a candidate when an upstream dry fixture can
    // provide the shared air path. The checker remains authoritative.
    if (fixture.kind !== "clothes-washer" && hasDryUpstream && fixture.wetVentAllowed !== false) {
      modes[fixture.id] = "wet";
      yield* walk(index + 1, hasDryUpstream);
    }
    delete modes[fixture.id];
  }
  yield* walk(0, false);
}

/**
 * Enumerate the complete ordered-trunk candidate family: every fixture order
 * and every dry/wet assignment in which wet branches have an upstream dry
 * vent. The trunk is a tree with one wye branch per fixture; a cap is explicit
 * and never turns a partial list into an infeasibility claim.
 */
export function enumerateSharedSegmentTopologies(
  fixtures: SharedFixtureInput[],
  maxTopologies: number,
): SharedTopologyEnumeration {
  if (!Number.isSafeInteger(maxTopologies) || maxTopologies <= 0) {
    throw new RangeError("maxTopologies must be a positive safe integer");
  }
  if (!fixtures.length || fixtures.some((fixture) => !fixture.id) ||
      new Set(fixtures.map((fixture) => fixture.id)).size !== fixtures.length) {
    throw new Error("At least one fixture with a unique non-empty ID is required");
  }
  const topologies: SharedSegmentTopology[] = [];
  let omittedAtLeast = 0;
  for (const order of permutations(fixtures.map((fixture) => fixture.id))) {
    for (const ventModes of modeAssignments(fixtures, order)) {
      // The adopted Washington washer-on-wet-vent clause is not encoded. Keep
      // those candidates visible so the independent checker can return its
      // explicit unsupported result instead of silently treating them as legal.
      const id = `${order.join(">")}|${order.map((fixtureId) => `${fixtureId}:${ventModes[fixtureId]}`).join(",")}`;
      if (topologies.length === maxTopologies) {
        omittedAtLeast = 1;
        return { status: "budget_exhausted", topologies, omittedAtLeast };
      }
      topologies.push({ id, junctionOrder: order, ventModes });
    }
  }
  return { status: "complete", topologies, omittedAtLeast };
}

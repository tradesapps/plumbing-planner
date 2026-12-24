import { UPC_703_2, dfuFor } from "../rules";
import type { SharedFixtureInput, SharedSegmentTopology } from "./shared-segment-topologies";

// Size air legs by private fixture load, independently of the drain diameter.
// This is a capacity screen only. The checker still reviews wet eligibility.
export function ventSizes(fixtures: ReadonlyMap<string, SharedFixtureInput>, topology: SharedSegmentTopology) {
  const loads = new Map<string, number>();
  let dryId: string | undefined;
  for (const id of topology.junctionOrder) {
    if (topology.ventModes[id] === "dry") dryId = id;
    if (!dryId) return undefined;
    const load = dfuFor(fixtures.get(id)!.kind, "private").dfu;
    loads.set(dryId, (loads.get(dryId) ?? 0) + load);
  }
  const sizes = [1.5, 2, 3, 4] as const;
  function sizeFor(ids: string[]) {
    const dfu = ids.reduce((sum, id) => sum + loads.get(id)!, 0);
    const minimum = Math.max(1.5, ...ids.map(id => fixtures.get(id)!.ventSizeIn ?? 1.5));
    return sizes.find(d => d >= minimum && UPC_703_2.ventDfu[d] >= dfu);
  }
  const dryIds = [...loads.keys()];
  const stack = sizeFor(dryIds);
  if (!stack) return undefined;
  const rises = new Map(dryIds.map(id => [id, sizeFor([id])!]));
  // In a linear header, only the fixtures on the side away from the stack
  // contribute to the segment between nodes i and i+1.
  function header(nodes: { id: string; kind: "fixture" | "stack" }[], i: number) {
    const side = i < nodes.findIndex(node => node.kind === "stack") ? nodes.slice(0, i + 1) : nodes.slice(i + 1);
    return sizeFor(side.map(node => node.id))!;
  }
  return { stack, rises, header };
}

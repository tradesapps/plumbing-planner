import { describe, expect, it } from "vitest";
import { searchBoundedRanges } from "../src/lane3/bounded-search";
import { enumerateConnectionTopologies } from "../src/lane3/topologies";
import type { ConnectionTopology } from "../src/lane3/topologies";

function reachesSink(edges: [string, string][], source: string, sink: string): boolean {
  const downstream = new Map<string, string[]>();
  for (const [from, to] of edges) downstream.set(from, [...(downstream.get(from) ?? []), to]);
  const seen = new Set<string>();
  let current = source;
  while (!seen.has(current)) {
    if (current === sink) return true;
    seen.add(current);
    const next = downstream.get(current) ?? [];
    if (next.length !== 1) return false;
    current = next[0];
  }
  return false;
}

describe("lane3 generic rooted topology enumeration", () => {
  it("enumerates the complete labeled binary-tree counts through five sources", () => {
    const counts = [1, 1, 3, 15, 105];
    for (let n = 1; n <= counts.length; n++) {
      const result = enumerateConnectionTopologies(
        Array.from({ length: n }, (_, index) => `fixture-${index + 1}`),
        "main",
        1000,
      );
      expect(result.status).toBe("complete");
      expect(result.topologies).toHaveLength(counts[n - 1]);
      expect(new Set(result.topologies.map((topology) => JSON.stringify(topology.edges))).size).toBe(counts[n - 1]);
    }
  });

  it("connects every source to one downstream sink with binary junctions", () => {
    const result = enumerateConnectionTopologies(["washer", "lav", "shower", "toilet"], "main", 100);
    expect(result.status).toBe("complete");
    for (const topology of result.topologies) {
      expect(topology.junctionIds).toHaveLength(2);
      expect(topology.edges).toHaveLength(6); // four source legs and two junction outlets
      for (const source of topology.sourceIds) expect(reachesSink(topology.edges, source, topology.sinkId)).toBe(true);
      for (const junction of topology.junctionIds) {
        expect(topology.edges.filter(([, to]) => to === junction)).toHaveLength(2);
        expect(topology.edges.filter(([from]) => from === junction)).toHaveLength(1);
      }
    }
  });

  it("reports a topology cap rather than implying complete enumeration", () => {
    const result = enumerateConnectionTopologies(["a", "b", "c", "d", "e"], "main", 10);
    expect(result.status).toBe("budget_exhausted");
    expect(result.topologies).toHaveLength(10);
    expect(result.omittedAtLeast).toBe(1);
  });

  it("passes each generated connection tree into the bounded candidate builder", () => {
    const generated = enumerateConnectionTopologies(["lav", "washer", "shower"], "main", 10);
    const result = searchBoundedRanges(generated.topologies.map((tree) => ({
      id: tree.id,
      dimensions: [],
      data: tree,
    })), { coarseStepIn: 12, finalStepIn: 0.25, maxBoxes: 20 }, {
      proveImpossible: () => undefined,
      materialize: (_box, topology) => topology.data as ConnectionTopology,
      verify: (tree) => ({ accepted: tree.edges.length === 4 }),
    });

    expect(result.status).toBe("feasible");
    if (result.status === "feasible") expect(result.route.sourceIds).toEqual(["lav", "shower", "washer"]);
  });

  it("rejects empty or colliding source and sink identifiers", () => {
    expect(() => enumerateConnectionTopologies([], "main", 10)).toThrow();
    expect(() => enumerateConnectionTopologies(["a", "a"], "main", 10)).toThrow();
    expect(() => enumerateConnectionTopologies(["main"], "main", 10)).toThrow();
  });
});

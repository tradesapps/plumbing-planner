export interface ConnectionTopology {
  id: string;
  sourceIds: string[];
  sinkId: string;
  junctionIds: string[];
  /** Directed from each fixture/source toward its downstream junction or sink. */
  edges: [string, string][];
}

export interface TopologyEnumeration {
  status: "complete" | "budget_exhausted";
  topologies: ConnectionTopology[];
  omittedAtLeast: number;
}

type Subtree =
  | { kind: "source"; sourceId: string }
  | { kind: "junction"; children: [Subtree, Subtree] };

function signature(node: Subtree): string {
  if (node.kind === "source") return JSON.stringify(node.sourceId);
  return `(${signature(node.children[0])},${signature(node.children[1])})`;
}

function *partitionsWithFirst<T>(items: T[]): Generator<[T[], T[]]> {
  const [first, ...tail] = items;
  function *assign(index: number, left: T[], right: T[]): Generator<[T[], T[]]> {
    if (index === tail.length) {
      if (right.length) yield [[first, ...left], right];
      return;
    }
    const item = tail[index];
    yield* assign(index + 1, [...left, item], right);
    yield* assign(index + 1, left, [...right, item]);
  }
  yield* assign(0, [], []);
}

function *subtrees(sourceIds: string[]): Generator<Subtree> {
  if (sourceIds.length === 1) {
    yield { kind: "source", sourceId: sourceIds[0] };
    return;
  }
  for (const [leftSources, rightSources] of partitionsWithFirst(sourceIds)) {
    for (const left of subtrees(leftSources)) {
      for (const right of subtrees(rightSources)) {
        const children: [Subtree, Subtree] = signature(left) <= signature(right) ? [left, right] : [right, left];
        yield { kind: "junction", children };
      }
    }
  }
}

function *rootedTrees(sourceIds: string[]): Generator<Subtree[]> {
  if (sourceIds.length === 1) {
    yield [{ kind: "source", sourceId: sourceIds[0] }];
    return;
  }
  for (const [leftSources, rightSources] of partitionsWithFirst(sourceIds)) {
    for (const left of subtrees(leftSources)) {
      for (const right of subtrees(rightSources)) {
        yield signature(left) <= signature(right) ? [left, right] : [right, left];
      }
    }
  }
}

function materializeTopology(sourceIds: string[], sinkId: string, roots: Subtree[], index: number): ConnectionTopology {
  const junctionIds: string[] = [];
  const edges: [string, string][] = [];
  const reservedIds = new Set([...sourceIds, sinkId]);
  let nextJunction = 1;
  const connect = (node: Subtree, downstream: string): void => {
    if (node.kind === "source") {
      edges.push([node.sourceId, downstream]);
      return;
    }
    let id = `j${nextJunction++}`;
    while (reservedIds.has(id)) id = `j${nextJunction++}`;
    reservedIds.add(id);
    junctionIds.push(id);
    edges.push([id, downstream]);
    for (const child of node.children) connect(child, id);
  };
  for (const root of roots) connect(root, sinkId);
  return {
    id: `tree-${index}`,
    sourceIds: sourceIds.slice(),
    sinkId,
    junctionIds,
    edges,
  };
}

/**
 * Enumerate every rooted binary connection tree for labeled sources and one
 * sink. Internal junctions have two incoming branches and one downstream leg.
 * A finite cap is explicit and reports that more topologies were omitted.
 */
export function enumerateConnectionTopologies(
  sourceIdsInput: string[],
  sinkId: string,
  maxTopologies: number,
): TopologyEnumeration {
  if (!Number.isSafeInteger(maxTopologies) || maxTopologies <= 0) {
    throw new RangeError("maxTopologies must be a positive safe integer");
  }
  if (!sinkId || !sourceIdsInput.length) throw new Error("At least one source and a sink are required");
  const sourceIds = sourceIdsInput.slice().sort((a, b) => a.localeCompare(b));
  if (sourceIds.some((id) => !id) || new Set(sourceIds).size !== sourceIds.length || sourceIds.includes(sinkId)) {
    throw new Error("Source and sink IDs must be non-empty and distinct");
  }

  const topologies: ConnectionTopology[] = [];
  const trees = rootedTrees(sourceIds);
  for (const roots of trees) {
    if (topologies.length === maxTopologies) {
      return { status: "budget_exhausted", topologies, omittedAtLeast: 1 };
    }
    topologies.push(materializeTopology(sourceIds, sinkId, roots, topologies.length + 1));
  }
  return { status: "complete", topologies, omittedAtLeast: 0 };
}

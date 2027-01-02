import { sizeRow } from "../data/fittings";
import { dist, lerp } from "../geom";
import { hubDepth } from "../route-fit";
import { UPC_703_2 } from "../rules";
import type { Vec3 } from "../types";

export const sizes = [1.5, 2, 3, 4] as const;
export type Size = (typeof sizes)[number];
export type Port = { id: string; point: Vec3; size: Size; axis?: Vec3 };
export type Link = { a: Vec3; b: Vec3; from: string; to: string; run: string };
export type Junction = {
  child: string;
  parent: string;
  point: Vec3;
  tee?: boolean;
  inverted?: boolean;
};
export type Edge = Link & {
  size: Size;
  start: number;
  end: number;
  dfu: number;
};
export type Join = Junction & {
  part: string;
  sizes: string;
  through: Size;
  side: Size;
  outlet: Size;
};
export type Sizing = {
  /** Horizontal drainage fixture units at each source. */
  loads: Record<string, number>;
  /** Explicitly accepted additional sizes at a future, uninstalled receiver. */
  largerOutlets?: Size[];
  /** Set false to compare against a stock list with only constant barrels. */
  integrated?: boolean;
};
export type Increaser = {
  part: "102";
  run: string;
  from: string;
  to: string;
  before: Size;
  after: Size;
  point: Vec3;
  length: number;
  station: number;
  first: number;
  last: number;
};
export type Assembly = {
  edges: Edge[];
  joins: Join[];
  increasers: Increaser[];
};
type Tail = Assembly & { size: Size; start: number; dfu: number };
const capacity = UPC_703_2.horizontalDfu;
const eps = 1e-8;

// Enumerate actual ABS port triples. Constant-barrel reducing wyes use
// the catalog's abbreviated key. Never infer a new row by reversing ports.
const wyes = sizes.flatMap((outlet) =>
  sizes.flatMap((through) =>
    sizes.flatMap((side) => {
      if (through > outlet || side > outlet) return [];
      const equal = through === outlet && side === outlet;
      const key =
        through !== outlet
          ? [outlet, through, side]
          : equal
            ? [outlet]
            : [outlet, side];
      const row = sizeRow(equal ? "wye" : "wye-reducing", key.join("x"), "ABS");
      if (!row?.runUp || row.runDown === undefined || !row.branch) return [];
      return [
        {
          through,
          side,
          outlet,
          part: row.note.part,
          sizes: [outlet, through, side].join("×"),
          up: row.runUp - row.runDown + hubDepth[through],
          down: row.runDown + hubDepth[outlet],
          lateral: row.branch + hubDepth[side],
        },
      ];
    }),
  ),
);

// #400 and #401, Charlotte pp. 36–37. In the existing #401
// data the stored runUp, branch and runDown are A, B and C in print.
// A is horizontal. B spans the vertical stops, C is below center. #400 repeats A below center.
const tees = sizes.flatMap((outlet) =>
  sizes.flatMap((side) => {
    if (side > outlet) return [];
    const same = side === outlet;
    const row = sizeRow(
      same ? "san-tee" : "san-tee-reducing",
      same ? String(outlet) : outlet + "x" + side,
      "ABS",
    );
    if (!row) return [];
    const a = same ? row.branch! : row.runUp!;
    const b = same ? row.run! : row.branch!;
    const c = same ? a : row.runDown!;
    return [
      {
        part: row.note.part,
        sizes: [outlet, outlet, side].join("×"),
        through: outlet,
        side,
        outlet,
        up: b - c + hubDepth[outlet],
        down: c + hubDepth[outlet],
        lateral: a + hubDepth[side],
      },
    ];
  }),
);

// A straight is coaxial. Split at a physical #102 only if its whole body
// clears the adjacent hub faces. Pick the midpoint for equal spare space.
function extend(
  link: Link,
  tail: Tail,
  target: Size,
  end: number,
): Assembly | undefined {
  const { size, start, dfu, edges, joins, increasers } = tail;
  const length = dist(link.a, link.b);
  if (target < size || length + eps < start + end) return;
  const before = { ...link, size, start, end, dfu };
  if (size === target) return { edges: [...edges, before], joins, increasers };
  const body = sizeRow("increaser", size + "x" + target, "ABS")?.overall;
  if (!body) return;
  const first = start + body / 2,
    last = length - end - body / 2;
  if (last + eps < first) return;
  const station = (first + last) / 2;
  const point = lerp(link.a, link.b, station / length);
  const node = "@@" + link.from;
  return {
    edges: [
      ...edges,
      { ...before, b: point, to: node, end: body / 2 },
      { ...before, a: point, from: node, size: target, start: body / 2 },
    ],
    joins,
    increasers: [
      ...increasers,
      {
        part: "102",
        run: link.run,
        from: link.from,
        to: link.to,
        before: size,
        after: target,
        point,
        length: body,
        station,
        first,
        last,
      },
    ],
  };
}

/** Build toward the outlet. Each subtree carries its actual outlet size,
 * occupied hub length and accumulated load. Never credit an increase after
 * a merge for an overloaded segment before that increase. */
export function* sizeTree(
  links: Link[],
  junctions: Junction[],
  ports: Port[],
  out: Port,
  sizing?: Sizing,
  corner?: (
    node: string,
    size: Size,
  ) => { before: number; after: number } | undefined,
): Generator<Assembly> {
  const outlets = [...new Set([out.size, ...(sizing?.largerOutlets ?? [])])];
  const max = Math.max(...outlets);
  const source = new Map(ports.map((p) => [p.id, p]));
  const joints = new Map(junctions.map((j) => ["@" + j.child, j]));
  function upstream(id: string): Tail[] {
    const p = source.get(id);
    if (p) {
      const dfu = sizing?.loads[id] ?? 0;
      return p.size > max || dfu > capacity[p.size]
        ? []
        : [
            {
              size: p.size,
              dfu,
              start: 0,
              edges: [],
              joins: [],
              increasers: [],
            },
          ];
    }
    const joint = joints.get(id);
    if (!joint) {
      const link = links.find((e) => e.to === id)!;
      const out: Tail[] = [];
      for (const tail of upstream(link.from)) {
        const turn = corner?.(id, tail.size);
        if (!turn) continue;
        const built = extend(link, tail, tail.size, turn.before);
        if (built)
          out.push({
            ...built,
            dfu: tail.dfu,
            size: tail.size,
            start: turn.after,
          });
      }
      return out;
    }
    const main = links.find((e) => e.to === id && e.run === joint.parent)!;
    const lateral = links.find((e) => e.to === id && e.run === joint.child)!;
    const left = upstream(main.from),
      right = upstream(lateral.from);
    const fits: Tail[] = [];
    for (const a of left)
      for (const b of right) {
        const dfu = a.dfu + b.dfu;
        for (const { up, down, lateral: reach, ...w } of joint.tee
          ? tees
          : wyes) {
          if (
            w.outlet > max ||
            dfu > capacity[w.outlet] ||
            w.through < a.size ||
            w.side < b.size
          )
            continue;
          if (
            !sizing &&
            (a.size !== w.through ||
              b.size !== w.side ||
              w.through !== w.outlet)
          )
            continue;
          if (sizing?.integrated === false && w.through !== w.outlet) continue;
          const first = extend(main, a, w.through, joint.inverted ? down : up),
            second = extend(lateral, b, w.side, reach);
          if (!first || !second) continue;
          fits.push({
            size: w.outlet,
            start: joint.inverted ? up : down,
            dfu,
            edges: [...first.edges, ...second.edges],
            joins: [...first.joins, ...second.joins, { ...joint, ...w }],
            increasers: [...first.increasers, ...second.increasers],
          });
        }
      }
    return fits;
  }
  const last = links.find((e) => e.to === out.id)!;
  for (const tree of upstream(last.from))
    for (const size of outlets) {
      if (!sizing && size !== tree.size) continue;
      const candidate = extend(last, tree, size, 0);
      if (candidate) yield candidate;
    }
}

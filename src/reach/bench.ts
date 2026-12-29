import { DEPTH, leg, RAD } from "./model";

// A bench sheet is independent of the lab job. Keep entered observations
// separate from all derived values, even on a round trip through the CLI.
export const schema = "reach.bench.v1";
export type BenchRecord = {
  schema: typeof schema;
  source: "example" | "observation";
  condition: "dry" | "assembled";
  model: "321" | "324";
  units: "in";
  cut: number;
  gap: number;
  offset: number;
  advance: number;
  error: number;
  seatA?: number;
  seatB?: number;
  note?: string;
};
export function inches(input: string) {
  const s = input.trim().replace(/["″]$/, "").trim();
  if (/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(s) && Number.isFinite(+s)) return +s;
  const m = /^(?:(\d+)[ -])?(\d+)\/(\d+)$/.exec(s);
  if (m && +m[3] > 0 && (!m[1] || +m[2] < +m[3])) {
    const n = +(m[1] ?? 0) + +m[2] / +m[3];
    if (Number.isFinite(n)) return n;
  }
  throw Error("Use inches such as 4.5, 4 1/2 or 1/32.");
}
export function readBench(raw: unknown): BenchRecord {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw Error("Choose a Reach bench record.");
  const r = raw as BenchRecord;
  if (
    r.schema !== schema ||
    r.units !== "in" ||
    !["example", "observation"].includes(r.source) ||
    !["dry", "assembled"].includes(r.condition) ||
    !["321", "324"].includes(r.model)
  )
    throw Error("Expected a 2″ ABS 321 or 324 bench record in inches.");
  if (
    r.note !== undefined &&
    (typeof r.note !== "string" || r.note.length > 240)
  )
    throw Error("Use a note of at most 240 characters.");
  for (const k of [
    "cut",
    "gap",
    "offset",
    "advance",
    "error",
    "seatA",
    "seatB",
  ] as const) {
    const n = r[k];
    if (n === undefined && (k === "seatA" || k === "seatB")) continue;
    if (
      typeof n !== "number" ||
      !Number.isFinite(n) ||
      n < 0 ||
      n > 1e6 ||
      (k === "cut" && !n)
    )
      throw Error("Check the " + k + " measurement in inches.");
  }
  return r;
}

type Range = [number, number];
const eps = 1e-10;
function intersect(...ranges: Range[]): Range | null {
  const lo = Math.max(...ranges.map((x) => x[0]));
  const hi = Math.min(...ranges.map((x) => x[1]));
  return hi < lo - eps ? null : [lo, Math.max(lo, hi)];
}
export function pairGeometry(model: BenchRecord["model"]) {
  const angle = model === "321" ? 45 : 22.5;
  const faceLeg = leg(angle);
  const sin = Math.sin(angle * RAD),
    cos = Math.cos(angle * RAD);
  const predict = (gap: number) => ({
    gap,
    offset: (2 * faceLeg + gap) * sin,
    advance: 2 * faceLeg + (2 * faceLeg + gap) * cos,
  });
  return { angle, faceLeg, sin, cos, predict } as const;
}
export function compareBench(input: unknown) {
  const r = readBench(input);
  const { angle, faceLeg, sin, cos, predict } = pairGeometry(r.model);
  const legs = 2 * faceLeg;
  const range = (n: number): Range => [Math.max(0, n - r.error), n + r.error];
  const gap = range(r.gap),
    cut = range(r.cut);
  const offset = range(r.offset),
    advance = range(r.advance);
  // Solve for ONE true gap that agrees with every reading. Projecting
  // separately and checking two independent residuals can accept no joint fit.
  const fromOffset: Range = [offset[0] / sin - legs, offset[1] / sin - legs];
  const fromAdvance: Range = [
    (advance[0] - legs) / cos - legs,
    (advance[1] - legs) / cos - legs,
  ];
  const fromEnds = intersect(gap, fromOffset, fromAdvance);
  const seat = (v?: number): Range =>
    v === undefined ? [0, cut[1]] : range(v);
  const a = seat(r.seatA),
    b = seat(r.seatB);
  function fromSeats(x: Range, y: Range): Range {
    return [cut[0] - x[1] - y[1], cut[1] - x[0] - y[0]];
  }
  const measuredGap = intersect(gap, fromSeats(a, b));
  // Charlotte Pipe TM-PL (Nov 2026), pp. 57–58. The dry comparison
  // and the stop comparison each constrain BOTH individual insertions.
  function withDepths(depths: Range) {
    const x = intersect(a, depths),
      y = intersect(b, depths);
    return x && y && fromEnds && intersect(fromEnds, fromSeats(x, y));
  }
  const seatGap = withDepths([0, DEPTH]);
  const fullGap = withDepths([DEPTH, DEPTH]);
  const drySeat: Range = [DEPTH / 2, (2 * DEPTH) / 3];
  const dryGap = withDepths(drySeat);
  const conditionGap = r.condition === "dry" ? dryGap : fullGap;
  const outcome = !measuredGap
    ? "readings-conflict"
    : !fromEnds
      ? "geometry-mismatch"
      : !seatGap
        ? "depth-mismatch"
        : fullGap
          ? "full-compatible"
          : "seating-compatible";
  const nominalGap = r.cut - 2 * DEPTH;
  const nominal = nominalGap < 0 ? null : predict(nominalGap);
  const observedGap = predict(r.gap);
  function residual(p: typeof observedGap) {
    return { offset: r.offset - p.offset, advance: r.advance - p.advance };
  }
  // Fixed inlet, parallel open ends. C is +X in the lab, D is −Z.
  // Compare two face predictions for the SAME physical cut. No inference
  // about which connector end moves in its socket is required.
  const face = ({ offset, advance }: { offset: number; advance: number }) =>
    [offset, 0, -advance] as const;
  const dc = nominal && nominal.offset - observedGap.offset;
  const dd = nominal && nominal.advance - observedGap.advance;
  const displacement =
    dc !== null && dd !== null
      ? {
          offset: dc,
          advance: dd,
          distance: Math.hypot(dc, dd),
          xyz: face({ offset: dc, advance: dd }),
        }
      : null;
  return {
    faces: {
      measured: face(r),
      usingGap: face(observedGap),
      full: nominal && face(nominal),
      toFull: displacement,
    },
    record: r,
    angle,
    faceLeg,
    socket: DEPTH,
    insertionSum: r.cut - r.gap,
    drySeat,
    conditionCompatible: conditionGap !== null,
    nominalGap,
    nominal,
    observedGap,
    fromNominal: nominal && residual(nominal),
    fromObservedGap: residual(observedGap),
    intervals: {
      gap,
      fromOffset,
      fromAdvance,
      measuredGap,
      fromEnds,
      seatGap,
      dryGap,
      fullGap,
    },
    outcome,
  } as const;
}
export type BenchResult = ReturnType<typeof compareBench>;

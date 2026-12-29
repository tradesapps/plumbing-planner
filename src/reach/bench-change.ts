import { readBench } from "./bench";

export const changeSchema = "reach.bench-change.v1";
type Bounds = [number, number];
export function benchChange(input: unknown) {
  if (
    !input ||
    typeof input !== "object" ||
    !("schema" in input) ||
    input.schema !== changeSchema ||
    !("first" in input) ||
    !("second" in input)
  )
    throw Error("Choose a pair of bench records.");
  const first = readBench(input.first),
    second = readBench(input.second);
  if (first.model !== second.model)
    throw Error("Use the same elbow pair for both measurements.");
  if (first.source !== second.source)
    throw Error("Keep simulated examples separate from your readings.");
  // A fixed pair in the same orientation has constant leg contributions.
  // They cancel. Cut length and insertion do not enter this equation.
  const angle = first.model === "321" ? 45 : 22.5;
  const sin = Math.sin((angle * Math.PI) / 180),
    cos = Math.cos((angle * Math.PI) / 180);
  const delta = (k: "gap" | "offset" | "advance") => second[k] - first[k];
  function change(k: "gap" | "offset" | "advance", factor = 1): Bounds {
    const lo = Math.max(0, second[k] - second.error) - (first[k] + first.error);
    const hi = second[k] + second.error - Math.max(0, first[k] - first.error);
    return [lo / factor, hi / factor];
  }
  const gap = change("gap"),
    fromOffset = change("offset", sin),
    fromAdvance = change("advance", cos);
  const lo = Math.max(gap[0], fromOffset[0], fromAdvance[0]);
  const hi = Math.min(gap[1], fromOffset[1], fromAdvance[1]);
  const common: Bounds | null = lo > hi + 1e-10 ? null : [lo, Math.max(hi, lo)];
  const observed = {
    gap: delta("gap"),
    offset: delta("offset"),
    advance: delta("advance"),
  };
  const predicted = { offset: sin * observed.gap, advance: cos * observed.gap };
  const residual = {
    offset: observed.offset - predicted.offset,
    advance: observed.advance - predicted.advance,
  };
  const resolved = gap[0] > 1e-10 || gap[1] < -1e-10;
  return {
    schema: changeSchema,
    first,
    second,
    angle,
    observed,
    predicted,
    residual,
    intervals: { gap, fromOffset, fromAdvance, common },
    resolved,
    outcome: !common ? "inconsistent" : !resolved ? "indistinct" : "compatible",
  } as const;
}
export type ChangeResult = ReturnType<typeof benchChange>;

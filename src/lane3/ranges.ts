/** Closed, disjoint numeric domains for range propagation in lane3. */
export interface Interval {
  min: number;
  max: number;
}

const EPS = 1e-9;

export function intervalUnion(input: Interval[]): Interval[] {
  const sorted = input
    .filter((value) => Number.isFinite(value.min) && Number.isFinite(value.max) && value.min <= value.max + EPS)
    .map((value) => ({ min: value.min, max: Math.max(value.min, value.max) }))
    .sort((a, b) => a.min - b.min || a.max - b.max);
  const output: Interval[] = [];
  for (const value of sorted) {
    const previous = output[output.length - 1];
    if (!previous || value.min > previous.max + EPS) output.push(value);
    else previous.max = Math.max(previous.max, value.max);
  }
  return output;
}

export function intersectIntervals(left: Interval[], right: Interval[]): Interval[] {
  const a = intervalUnion(left);
  const b = intervalUnion(right);
  const output: Interval[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    const min = Math.max(a[i].min, b[j].min);
    const max = Math.min(a[i].max, b[j].max);
    if (min <= max + EPS) output.push({ min, max: Math.max(min, max) });
    if (a[i].max < b[j].max) i++;
    else j++;
  }
  return intervalUnion(output);
}

export interface LowerBoundPropagation {
  left: Interval[];
  right: Interval[];
  feasible: boolean;
  /** Keep this relation attached; interval projections alone lose correlation. */
  relation: { rightAtLeast: { scale: number; timesLeftPlus: number } };
}

/**
 * Arc-prune domains for `right >= scale * left + offset`, where scale > 0.
 * The returned intervals are conservative projections. Callers must retain
 * `relation` and propagate again after every domain split.
 */
export function propagateLowerBound(
  leftInput: Interval[],
  rightInput: Interval[],
  scale: number,
  offset = 0,
): LowerBoundPropagation {
  if (!Number.isFinite(scale) || scale <= 0 || !Number.isFinite(offset)) {
    throw new RangeError("scale must be positive and offset finite");
  }
  let left = intervalUnion(leftInput);
  let right = intervalUnion(rightInput);
  if (!left.length || !right.length) {
    return { left: [], right: [], feasible: false, relation: { rightAtLeast: { scale, timesLeftPlus: offset } } };
  }

  const highestRight = right[right.length - 1].max;
  const leftLimit = (highestRight - offset) / scale;
  left = intervalUnion(left.flatMap((range) => {
    const max = Math.min(range.max, leftLimit);
    return max + EPS < range.min ? [] : [{ min: range.min, max }];
  }));
  if (!left.length) {
    return { left, right: [], feasible: false, relation: { rightAtLeast: { scale, timesLeftPlus: offset } } };
  }

  const lowestLeft = left[0].min;
  const rightLimit = scale * lowestLeft + offset;
  right = intervalUnion(right.flatMap((range) => {
    const min = Math.max(range.min, rightLimit);
    return min > range.max + EPS ? [] : [{ min, max: range.max }];
  }));
  return {
    left: right.length ? left : [],
    right,
    feasible: left.length > 0 && right.length > 0,
    relation: { rightAtLeast: { scale, timesLeftPlus: offset } },
  };
}

/** Partition every interval into closed cells no wider than `step`; gaps stay gaps. */
export function partitionIntervals(input: Interval[], step: number): Interval[] {
  if (!Number.isFinite(step) || step <= 0) throw new RangeError("step must be positive and finite");
  const output: Interval[] = [];
  for (const range of intervalUnion(input)) {
    if (range.max - range.min <= EPS) {
      output.push(range);
      continue;
    }
    let at = range.min;
    while (at < range.max - EPS) {
      const next = Math.min(range.max, at + step);
      output.push({ min: at, max: next });
      at = next;
    }
  }
  return output;
}

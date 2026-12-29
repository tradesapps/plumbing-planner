// Partition at all stationary points, including tangencies. On each
// monotonic subinterval at most one sign-changing root remains.
export function roots(p: number[], lo: number, hi: number): number[] {
  while (p.length && p.at(-1) === 0) p = p.slice(0, -1);
  if (p.length < 2) return [];
  if (p.length === 2) {
    const x = -p[0] / p[1];
    return x >= lo && x <= hi ? [x] : [];
  }
  const critical = roots(
    p.slice(1).map((v, j) => v * (j + 1)),
    lo,
    hi,
  );
  const bounds = [lo, ...critical, hi],
    found: number[] = [];
  const value = (x: number) => p.reduceRight((n, c) => n * x + c, 0);
  for (const x of bounds) {
    const scale = p.reduceRight((n, c) => n * Math.abs(x) + Math.abs(c), 0);
    if (Math.abs(value(x)) <= 1e-12 * (1 + scale)) found.push(x);
  }
  for (let j = 1; j < bounds.length; j++) {
    let l = bounds[j - 1],
      r = bounds[j];
    const a = value(l),
      b = value(r);
    if (a * b >= 0) continue;
    for (let i = 0; i < 70; i++) {
      const m = (l + r) / 2;
      if (m === l || m === r) break;
      if (value(m) * a > 0) l = m;
      else r = m;
    }
    found.push((l + r) / 2);
  }
  return [...new Set(found)].sort((x, y) => x - y);
}

export function sum(a: number[], b: number[], scale = 1) {
  return Array.from(
    { length: Math.max(a.length, b.length) },
    (_, i) => (a[i] ?? 0) + scale * (b[i] ?? 0),
  );
}
export function product(a: number[], b: number[]) {
  const out = Array(a.length + b.length - 1).fill(0) as number[];
  for (let i = 0; i < a.length; i++)
    for (let j = 0; j < b.length; j++) out[i + j] += a[i] * b[j];
  return out;
}

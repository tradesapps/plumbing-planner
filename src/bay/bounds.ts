// Closed, outward-rounded intervals. One unit is 2^-40 inch for lengths.
// Inputs are finite JS numbers. Scaling by a power of two is exact in the
// domain used here, and all subsequent endpoint arithmetic uses integers.
export const unit = 1n << 40n;
export type I = { lo: bigint; hi: bigint };
export const bound = (lo: bigint, hi = lo): I => ({ lo, hi });
export const real = (x: number): I => {
  if (!Number.isFinite(x) || Math.abs(x) > 1024)
    throw RangeError("Outside audit input domain");
  const n = x * Number(unit);
  return bound(BigInt(Math.floor(n)), BigInt(Math.ceil(n)));
};
export const add = (a: I, b: I) => bound(a.lo + b.lo, a.hi + b.hi);
export const neg = (a: I) => bound(-a.hi, -a.lo);
export const sub = (a: I, b: I) => add(a, neg(b));
export const lower = (x: bigint, y: bigint) => (x < y ? x : y);
export const higher = (x: bigint, y: bigint) => (x > y ? x : y);
function floor(n: bigint, d: bigint) {
  return n < 0n ? (n - d + 1n) / d : n / d;
}
export function mul(a: I, b: I) {
  const products = [a.lo * b.lo, a.lo * b.hi, a.hi * b.lo, a.hi * b.hi];
  return bound(
    floor(products.reduce(lower), unit),
    -floor(-products.reduce(higher), unit),
  );
}
export function div(a: I, b: I) {
  if (b.lo <= 0n) throw RangeError("Expected a strictly positive divisor");
  return bound(
    floor(a.lo * unit, a.lo < 0n ? b.lo : b.hi),
    -floor(-a.hi * unit, a.hi < 0n ? b.hi : b.lo),
  );
}
export const square = (x: I) =>
  x.lo >= 0n || x.hi <= 0n ? mul(x, x) : bound(0n, mul(x, x).hi);
function isqrt(n: bigint) {
  if (n < 0n) throw RangeError("Negative radicand");
  if (n < 2n) return n;
  let guess = 1n << BigInt(Math.ceil(n.toString(2).length / 2));
  for (;;) {
    const next = (guess + n / guess) >> 1n;
    if (next >= guess) return guess;
    guess = next;
  }
}
export function sqrt(a: I) {
  const top = a.hi * unit;
  const r = isqrt(top);
  return bound(isqrt(a.lo * unit), r * r === top ? r : r + 1n);
}
export const zero = real(0),
  one = real(1),
  two = real(2);
const half = real(0.5),
  c45 = sqrt(half);
const c22 = sqrt(mul(half, add(one, c45))),
  s22 = sqrt(mul(half, sub(one, c45)));
const cosines = [one, c22, c45, s22, zero];
export function ray(k: number) {
  if (!Number.isInteger(k) || Math.abs(k) >= 4)
    throw RangeError("Unsupported heading");
  const v = cosines[4 - Math.abs(k)];
  return { x: cosines[Math.abs(k)], z: k < 0 ? neg(v) : v };
}

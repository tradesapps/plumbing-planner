// Closed fixed-point intervals for necessary conditions only. Each operation
// rounds out. Never use a rounded display number in an exclusion decision.
const scale = 1_000_000_000_000n;
const floor = (n: bigint, d: bigint) =>
  n >= 0n ? n / d : -((-n + d - 1n) / d);
const ceil = (n: bigint, d: bigint) => -floor(-n, d);
function isqrt(n: bigint) {
  if (n < 0n) throw Error("Negative radicand");
  if (n < 2n) return n;
  let q = 1n << BigInt(Math.ceil(n.toString(2).length / 2));
  for (;;) {
    const next = (q + n / q) / 2n;
    if (next >= q) return q;
    q = next;
  }
}
const min = (a: bigint, b: bigint) => (a < b ? a : b);
const max = (a: bigint, b: bigint) => (a > b ? a : b);

export class Interval {
  constructor(
    readonly lo: bigint,
    readonly hi: bigint,
  ) {
    if (lo > hi) throw Error("Empty interval");
  }
  static fraction(a: number, b = 1) {
    if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || b <= 0)
      throw Error("Expected exact fraction");
    const n = BigInt(a) * scale,
      d = BigInt(b);
    return new Interval(floor(n, d), ceil(n, d));
  }
  static decimal(a: number) {
    if (!Number.isFinite(a) || Math.round(a * 1e6) / 1e6 !== a)
      throw Error("Use six decimal places or fewer");
    return this.fraction(Math.round(a * 1e6), 1e6);
  }
  add(q: Interval) {
    return new Interval(this.lo + q.lo, this.hi + q.hi);
  }
  sub(q: Interval) {
    return new Interval(this.lo - q.hi, this.hi - q.lo);
  }
  mul(q: Interval) {
    const corners = [
      this.lo * q.lo,
      this.hi * q.lo,
      this.lo * q.hi,
      this.hi * q.hi,
    ];
    return new Interval(
      floor(corners.reduce(min), scale),
      ceil(corners.reduce(max), scale),
    );
  }
  div(q: Interval) {
    if (q.lo <= 0n) throw Error("Expected positive divisor");
    return new Interval(
      floor(this.lo * scale, this.lo < 0n ? q.lo : q.hi),
      ceil(this.hi * scale, this.hi < 0n ? q.hi : q.lo),
    );
  }
  sqrt() {
    const x = isqrt(this.hi * scale);
    return new Interval(
      isqrt(this.lo * scale),
      x * x === this.hi * scale ? x : x + 1n,
    );
  }
  hull(q: Interval) {
    return new Interval(min(this.lo, q.lo), max(this.hi, q.hi));
  }
  extend(r: bigint) {
    return new Interval(this.lo - r, this.hi + r);
  }
  get upperMicros() {
    return Number(ceil(this.hi, 1_000_000n));
  }
  get lowerMicros() {
    return Number(floor(this.lo, 1_000_000n));
  }
}

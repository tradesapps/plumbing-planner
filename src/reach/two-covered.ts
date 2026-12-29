import { fixedBy } from "./model";
import type { Session } from "./session";
import type { Span } from "./segment";
import { twoGeometry, type TwoRequest } from "./two-cuts";
import { guardedRoll } from "./two-guarded-marks";
import { twoError, validateErrors, type Errors } from "./two-error";
import { inset } from "./fall-range";
import { placeOutlet, type PlaceOutlet } from "./outlet-proposal";

const eps = 1e-10;
export function cutRegion(
  s: Session,
  point: number[],
  r: TwoRequest,
  e: Errors,
  connector?: number,
) {
  validateErrors(e);
  if (fixedBy(s.locks, "pipe"))
    throw Error("Use two free cuts and a free last roll.");
  if (connector !== undefined && !Number.isFinite(connector))
    throw Error("Choose a finite connector cut.");
  const g = twoGeometry(s, point, r),
    turns = inset(g.domain.turns, e.turn, 1e-10);
  const none = (failure: string) => ({
    failure,
    span: null,
    ends: null,
    middle: null,
    selected: null,
    section: null,
    preview: null,
  });
  if (g.failure) return none(g.failure);
  if (!turns.length) return none("roll error exceeds available turns");
  const { q, v, c, sn, f } = g,
    { axis, turn } = guardedRoll(g, e, turns);
  const A = g.A + e.connector,
    B = g.B - e.connector,
    U = g.U + e.outlet,
    V = g.V - e.outlet;
  if (A > B + 1e-12 || U > V + 1e-12) return none("saw errors exceed stock");
  // At the common limiting turn use orthonormal coordinates (X,Y)
  // in the connector/outlet plane. Dv + Lu maps to (D+cL, sn L).
  const yAxis = axis.clone().addScaledVector(v, -c).divideScalar(sn);
  const x = q.dot(v),
    y = q.dot(yAxis),
    h = q.clone().addScaledVector(v, -x).addScaledVector(yAxis, -y).length();
  if (h > r.tolerance + 1e-11)
    return none("target outside the limiting plane allowance");
  const radius = Math.sqrt(Math.max(0, (r.tolerance - h) * (r.tolerance + h)));
  const centers = [...new Set([-e.connector, e.connector])].flatMap((a) =>
    [...new Set([-e.outlet, e.outlet])].map((b) => [x - a - c * b, y - sn * b]),
  );
  function slice(D: number): Span | null {
    let low = U,
      high = V;
    for (const [X, Y] of centers) {
      const perp = Math.abs((X - D) * sn - Y * c);
      if (perp > radius + 1e-12) return null;
      const at = (X - D) * c + Y * sn;
      const half = Math.sqrt(Math.max(0, (radius - perp) * (radius + perp)));
      low = Math.max(low, at - half);
      high = Math.min(high, at + half);
    }
    if (low > high + 1e-12) return null;
    return low > high ? [(low + high) / 2, (low + high) / 2] : [low, high];
  }
  const candidates = [A, B];
  // An extremal D occurs at a D edge, a disk tangent, a disk/stock
  // crossing or two disk boundaries. Only feasible slices survive.
  for (const [i, [X, Y]] of centers.entries()) {
    const mid = X - (Y * c) / sn;
    candidates.push(mid - radius / sn, mid + radius / sn);
    for (const L of [U, V]) {
      const off = Math.abs(Y - L * sn);
      if (off > radius + eps) continue;
      const half = Math.sqrt(Math.max(0, (radius - off) * (radius + off)));
      candidates.push(X - c * L - half, X - c * L + half);
    }
    for (const [a, b] of centers.slice(i + 1)) {
      const dx = a - X,
        dy = b - Y,
        d = Math.hypot(dx, dy);
      if (!d || d > 2 * radius + eps) continue;
      const half = Math.sqrt(Math.max(0, (radius - d / 2) * (radius + d / 2)));
      const center = (X + a - ((Y + b) * c) / sn) / 2,
        k = ((dy + (dx * c) / sn) * half) / d;
      candidates.push(center - k, center + k);
    }
  }
  const ds = candidates
    .filter((d) => d >= A - eps && d <= B + eps)
    .map((d) => Math.max(A, Math.min(B, d)))
    .filter((d) => slice(d));
  if (!ds.length) return none("no common setting for both cuts within limits");
  const min = Math.min(...ds),
    max = Math.max(...ds);
  const span: Span = [min - 2 * f, max - 2 * f];
  function at(D: number, outlet?: number) {
    const [l, u] = slice(D)!;
    const L = outlet === undefined ? (l + u) / 2 : outlet + f;
    if (!Number.isFinite(L) || L < l - 1e-11 || L > u + 1e-11)
      throw Error("Outlet outside covered range.");
    const fit = g.fit(turn, D, L);
    const check = twoError(s, point, r, fit.pose, e);
    if (!check.covered) throw Error("The two-cut witness did not replay.");
    const cmd: PlaceOutlet = {
      type: "placeTwo",
      point,
      turn,
      connector: fit.connector,
      cut: fit.outlet,
      minConnector: r.minConnector,
      maxConnector: r.maxConnector,
      minCut: r.minCut,
      maxCut: r.maxCut,
      tolerance: r.tolerance,
      axis: r.axis,
      degrees: r.degrees,
      minimumFall: r.minimumFall,
      errors: e,
    };
    placeOutlet(s, cmd);
    return { outlet: [l - f, u - f] as Span, fit, check, cmd };
  }
  function distance(c: number) {
    if (!Number.isFinite(c) || c < span[0] || c > span[1])
      throw Error("Connector outside covered range.");
    return Math.min(max, Math.max(min, c + 2 * f));
  }
  const selected =
    connector !== undefined && connector >= span[0] && connector <= span[1]
      ? at(Math.min(max, Math.max(min, connector + 2 * f)))
      : null;
  return {
    failure: null,
    span,
    ends: [at(min), at(max)],
    middle: at((min + max) / 2),
    selected,
    section(c: number): Span {
      const [a, b] = slice(distance(c))!;
      return [a - f, b - f];
    },
    preview(c: number, l: number) {
      return at(distance(c), l);
    },
  };
}

export function coveredLengths(...args: Parameters<typeof cutRegion>) {
  const { section, preview, ...result } = cutRegion(...args);
  return result;
}

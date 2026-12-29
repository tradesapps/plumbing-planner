import { saw } from "./saw";
import type { Target } from "./model";
import type { Session } from "./session";

type Check = ReturnType<typeof saw>;
export function sawRange(
  s: Session,
  t: Target,
  holdConnector = false,
  position = 1 / 16,
  direction = 1,
  first = 0.1,
  second = 0.1,
  cap = 0.25,
  checks = 24,
  budget = 128,
) {
  if (
    !Number.isFinite(cap) ||
    cap <= 0 ||
    cap > 36 ||
    !Number.isInteger(checks) ||
    checks < 1 ||
    checks > 48
  )
    throw Error("Use a positive cap up to 36″ and 1–48 trials.");
  const resolution = 0.0001;
  let tested = 0,
    lower: Check | undefined,
    upper: Check | undefined;
  const check = (error: number) => {
    tested++;
    const r = saw(
      s,
      t,
      error,
      holdConnector,
      position,
      direction,
      first,
      second,
      budget,
    );
    if (r.status === "covered" && (!lower || error > lower.error)) lower = r;
    if (
      (r.status === "miss" || r.status === "length") &&
      (!upper || error < upper.error)
    )
      upper = r;
    return r;
  };
  const result = (
    status:
      "bounded" | "unresolved" | "no free cuts" | "zero fails" | "through cap",
  ) => ({ status, cap, resolution, tested, checks, lower, upper });
  const zero = check(0);
  if (!zero.pieces.length) return { ...result("no free cuts"), zero };
  if (zero.status === "miss") return result("zero fails");
  if (zero.status !== "covered" || tested >= checks)
    return result("unresolved");
  const top = check(cap);
  if (top.status === "covered") return result("through cap");
  // All larger boxes contain every miss in a smaller one. A numerical
  // cutoff cannot shrink either side, so try neighboring probes on a tie.
  let lo = 0,
    hi = cap;
  while (tested < checks && hi - lo > resolution) {
    const mid = (lo + hi) / 2;
    const r = check(mid);
    if (r.status === "unresolved") {
      if (tested < checks) check(mid - resolution / 4);
      if (tested < checks) check(mid + resolution / 4);
      if ((lower?.error ?? 0) === lo && (upper?.error ?? cap) === hi) break;
    }
    lo = lower?.error ?? 0;
    hi = upper?.error ?? cap;
  }
  return result(upper && hi - lo <= resolution ? "bounded" : "unresolved");
}

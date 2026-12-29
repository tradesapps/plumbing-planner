import { fallError } from "./fall-error";
import { build, fixedBy, MAX_GAP, type Pose } from "./model";
import type { Session } from "./session";
import type { LabRequest, Mode } from "./lab-connector";

// Run on an already fitted pose with the original job's locks. For each
// roll pair the endpoint moves linearly with gap. The maximum distance
// along that line lies at an extreme, and both grades are length invariant.
export function connectorError(
  source: Session,
  pose: Pose,
  mode: Mode,
  r: LabRequest,
  trapError = 0,
) {
  const first = r.firstError ?? 0;
  const saw = mode === "new" ? r.saw : 0;
  if (
    !Number.isFinite(saw) ||
    saw < 0 ||
    pose.gap - saw < -1e-12 ||
    pose.gap + saw > MAX_GAP + 1e-12 ||
    (mode === "new" && build(pose).cut + saw > r.maxCut + 1e-12)
  )
    throw Error("Check the cut and saw allowance.");
  if (mode === "existing" && pose.gap !== source.pose.gap)
    throw Error("Keep the measured connector length.");
  const checks = [...new Set([-saw, saw])].map((delta) => {
    const x = { ...pose, gap: pose.gap + delta };
    const cut = build(x).cut;
    const result = fallError(
      { ...source, pose: x },
      r.minimum,
      first,
      r.error,
      r.limits,
      trapError,
    );
    const { connector, exit, end } = result;
    if (!connector.meets || !exit.meets) {
      const part = connector.meets ? "exit" : "connector";
      const { roll, turn, rate } = result[part];
      return {
        cut,
        status: "miss" as const,
        failure: { part, roll, turn, rate },
      };
    }
    if (end?.failure)
      return {
        cut,
        status: "miss" as const,
        failure: { part: "outlet", ...end.failure },
      };
    if (!end?.upper) return { cut, status: "unresolved" as const };
    return { cut, status: "covered" as const, upper: end.upper };
  });
  const failure = checks.find((x) => x.status === "miss");
  const status = failure
    ? "miss"
    : checks.every((x) => x.status === "covered")
      ? "covered"
      : "unresolved";
  return {
    status,
    first: fixedBy(source.locks, "first") ? 0 : first,
    second: r.error,
    saw,
    checks,
    failure,
  };
}

import { read, restore, type Session } from "./session";
import { build } from "./model";
import { checkLimits, type CutLimits } from "./cut-limits";
import { fallThreshold } from "./three-grade";

type JobCopy = {
  s: Session;
  values: number[];
  source: string;
  minimum?: number;
  caps?: CutLimits;
};
function supported(raw: string | null) {
  if (!raw) throw Error("Save your assembly in the lab first.");
  const job = read(raw);
  if (job.pose.trap === null || job.pose.tail === null)
    throw Error(
      "The saved job needs a rigid trap and an outlet pipe. Add both in the lab and save it.",
    );
  return job;
}
export function jobCopy(raw: string | null, previous?: Session): JobCopy {
  const s = supported(raw);
  if (previous) restore(previous, JSON.stringify(s));
  const m = build(s.pose);
  return {
    s,
    source: JSON.stringify(s),
    values: s.outlet?.slice() ?? [...m.point, ...m.axis],
  };
}
export function readJobCopy(raw: string): JobCopy {
  const data = JSON.parse(raw);
  const base = supported(data?.source);
  const s = restore(base, JSON.stringify(data.s));
  if (
    !Array.isArray(data.values) ||
    data.values.length !== 6 ||
    !data.values.every(Number.isFinite) ||
    !(Math.hypot(...data.values.slice(3)) > 0)
  )
    throw Error("The saved copy has an invalid target.");
  if (data.minimum !== undefined) fallThreshold(data.minimum);
  if (data.caps !== undefined) checkLimits(data.caps);
  return {
    s,
    source: JSON.stringify(base),
    values: data.values,
    minimum: data.minimum,
    caps: data.caps,
  };
}
export function changedSource(source: string, raw: string | null) {
  try {
    return JSON.stringify(supported(raw)) !== source;
  } catch {
    return true;
  }
}

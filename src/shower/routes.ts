import { Vector3 as V } from "three";
import { assess, solveFrame, type Settings, type Job } from "./layout";
import { returnPlans } from "./offset";
import { witness, replay } from "./replay";

// This subfamily holds the branch, tee, both penetrations and the first
// elbow center fixed. No search through cut lists from the old experiment.
export function ventRoutes(
  job: Job,
  grade = 0.25,
  reverse = false,
  plumbDrop = false,
) {
  const settings: Settings = { family: "square", grade, reverse, plumbDrop };
  const f = solveFrame(job, settings);
  const bore = new V().copy(job.site.openings[1].center);
  const tap = f.join
    .clone()
    .addScaledVector(f.b, bore.clone().sub(f.join).dot(f.b));
  const q = bore.clone().sub(tap).normalize();
  const first = tap.clone().addScaledVector(q, (6 - tap.y) / q.y);
  const tests = Array.from({ length: 9 }, (_, i) => 2 + i / 16);
  const plans = tests.flatMap((cut) => returnPlans(first, q, f.stack, cut, 2));
  const routes = plans.map((plan) => {
    const l = assess(job, settings, { ...f, tap, q, bends: plan.bends });
    const result = replay(job, witness(l));
    return { plan, layout: l, verified: result.ok && !l.findings.length };
  });
  return {
    routes,
    tests,
    first,
    tap,
    q,
    passing: routes.filter((r) => r.verified).length,
  };
}

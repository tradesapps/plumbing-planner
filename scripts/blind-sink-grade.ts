// #234. AFTER disclosure only. Test the same grade sensitivities if a
// caller hands both legs to the planner in one run. No new prediction.
import { createSampleProject } from "../src/sample";
import { buildOne, slopeBudgets } from "../src/route";
import { evaluateRules } from "../src/rules";
import { v } from "../src/geom";
import type { RunSpec, Vec3 } from "../src/types";

const base = createSampleProject();
function grade(points: Vec3[]) {
  const run: RunSpec = {
    id: "sink",
    name: "grade only",
    service: "drain",
    size: 1.5,
    points,
  };
  const project = {
    ...base,
    runs: [run],
    blocking: [],
    fixtures: [],
    stack: { ...base.stack, alongIn: -200 },
  };
  const built = [buildOne(project, run)];
  const budgets = slopeBudgets(project, built, [], []);
  const hit = evaluateRules(project, {
    built,
    budgets,
    holes: [],
    crossings: [],
  }).find((h) => h.ruleId === "dwv.slope");
  if (!hit || budgets.length !== 1) throw Error("Missing grade check");
  const b = budgets[0];
  return {
    plan: b.lengthIn,
    drop: b.actualFallIn,
    surplus: b.slopeSurplusIn,
    stop: b.gradeStop ?? null,
    budget: b.status,
    rule: hit.status,
  };
}
for (const [entry, tee] of [
  [0, 0],
  [3, 0],
  [3, 3],
]) {
  for (const arm of [6, 12, 18, 24])
    for (const left of [12, 24, 36])
      for (const old of [0.25, 0.5, 1, 2])
        for (const loss of [0, 1, 2, 3])
          for (const outlet of [-0.75, -0.5, -0.25]) {
            const a = v(0, outlet - loss, arm),
              b = v(0, -entry, 0),
              c = v(-left, -tee - (left * old) / 12, 0);
            const site = { entry, tee, arm, left, old, loss, outlet };
            const legs = [grade([a, b]), grade([b, c])];
            const whole = grade([a, b, c]);
            console.log(JSON.stringify({ site, legs, whole }));
          }
}

// Does a separate fitting flag necessarily catch this? Keep the end
// centers and final rising direction, allow the incoming bearing to move.
// Split an exact 90° turn into two 45s by clipping the virtual corner.
// This checks directions and grades, not seat or body clearance.
{
  const { Vector3 } = await import("three");
  const start = new Vector3(0, -0.5, 12),
    end = new Vector3(-24, -2, 0);
  const axis = new Vector3(-24, 1, 0).normalize();
  const corner = end
    .clone()
    .addScaledVector(axis, -end.clone().sub(start).dot(axis));
  const incoming = corner.clone().sub(start).normalize();
  const points = [
    start,
    corner.clone().addScaledVector(incoming, -4),
    corner.clone().addScaledVector(axis, 4),
    end,
  ].map((q) => v(q.x, q.y, q.z));
  const run: RunSpec = {
    id: "turns",
    name: "turn check",
    size: 1.5,
    service: "drain",
    points,
  };
  const project = {
    ...base,
    runs: [run],
    blocking: [],
    fixtures: [],
    stack: { ...base.stack, alongIn: -24, perpIn: 0, size: 2 as const },
  };
  const built = [buildOne(project, run)];
  const budgets = slopeBudgets(project, built, [], []);
  const rules = evaluateRules(project, {
    built,
    budgets,
    holes: [],
    crossings: [],
  }).filter((r) => ["dwv.slope", "dwv.fitting-direction"].includes(r.ruleId));
  console.log(
    JSON.stringify({
      points,
      whole: grade(points),
      legs: points.slice(1).map((q, i) => grade([points[i], q])),
      checks: rules.map((r) => [r.ruleId, r.status, r.inputs.catalogId]),
    }),
  );
}

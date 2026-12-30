// #234. Only the original Home Improvement question 109831, March 7, 2017.
// Run from the pinned checkout. All distances in inches, y positive up.
// The model sees a proposed kitchen outlet and an existing wall connection.
// No placement of a disposal, tubular trap, studs or concealed plumbing inferred.
import { buildOne, slopeBudgets, fittingVerdictShape } from "../src/route";
import { createSampleProject } from "../src/sample";
import { v } from "../src/geom";
import type { Project, RunSpec } from "../src/types";

const original = { intendedOutletY: -0.5, proposedLowering: 3 };
const defaults = createSampleProject();
const project: Project = {
  ...defaults,
  name: "Relative fall only",
  slopeInPerFt: 0.25,
  runs: [],
  fixtures: [],
  blocking: [],
  // Project boilerplate, keep the unused stack off all test segments.
  stack: { ...defaults.stack, alongIn: -200 },
};

// Separate runs prevent a downstream drop from concealing a backfall.
function fall(plan: number, start: number, end: number) {
  const spec: RunSpec = {
    id: "screen",
    name: "one leg",
    size: 1.5,
    service: "drain",
    points: [v(plan, start, 0), v(0, end, 0)],
  };
  const [b] = slopeBudgets(project, [buildOne(project, spec)], [], []);
  if (!b || b.lengthIn !== plan) throw Error("Not a horizontal run");
  return {
    actual: b.actualFallIn,
    required: b.requiredFallIn,
    surplus: b.slopeSurplusIn,
    flag: b.status,
  };
}

const actions = [
  { name: "unchanged", entry: 0, receiver: 0 },
  { name: "entry only", entry: original.proposedLowering, receiver: 0 },
  {
    name: "entry and receiver",
    entry: original.proposedLowering,
    receiver: original.proposedLowering,
  },
];

function trials(
  arm: number,
  left: number,
  oldSlope: number,
  loss: number,
  outlet: number,
) {
  return actions.map((a) => {
    const front = fall(arm, outlet - loss, -a.entry);
    const wall = fall(left, -a.entry, (-oldSlope * left) / 12 - a.receiver);
    // Use the actual surplus, not the legacy display flag's rounding band.
    const grade = front.surplus >= 0 && wall.surplus >= 0;
    return { action: a.name, front, wall, grade };
  });
}

// Optional coarse fitting classification for the left turn into a stack.
// Equal grade along each leg. No claim that an actual stack has this size,
// location or even exists at the assumed position. No rigid socket check.
function turn(trim: number) {
  const p = {
    ...project,
    stack: { ...project.stack, alongIn: -24, size: 2 as const },
  };
  const plan = [[0, 12], [0, trim], ...(trim ? [[-trim, 0]] : []), [-24, 0]];
  const rate = 0.75 / (36 - 2 * trim + Math.SQRT2 * trim);
  let y = -3 + 12 / 48;
  const points = plan.map(([x, z], i) => {
    if (i) y -= Math.hypot(x - plan[i - 1][0], z - plan[i - 1][1]) * rate;
    return v(x, y, z + 1.75);
  });
  const r = buildOne(p, {
    id: "arm",
    name: "arm",
    size: 1.5,
    service: "drain",
    points,
  });
  return {
    points,
    fittings: r.fittings.map((f) => [
      f.catalogId,
      f.dirClass,
      fittingVerdictShape(f),
    ]),
  };
}

const tally = actions.map((a) => ({
  action: a.name,
  grade: 0,
  flag: 0,
  total: 0,
}));
for (const arm of [6, 12, 18, 24])
  for (const left of [12, 24, 36])
    for (const oldSlope of [0.25, 0.5, 1, 2])
      for (const loss of [0, 1, 2, 3])
        for (const outlet of [-0.75, -0.5, -0.25])
          trials(arm, left, oldSlope, loss, outlet).forEach((r, i) => {
            tally[i].grade += Number(r.grade);
            tally[i].flag += Number(
              r.front.flag === "pass" && r.wall.flag === "pass",
            );
            tally[i].total++;
          });

console.log(
  JSON.stringify(
    {
      original,
      gradeInPerFoot: project.slopeInPerFt,
      reference: {
        arm: 12,
        left: 24,
        oldSlope: 0.25,
        loss: 0,
        rows: trials(12, 24, 0.25, 0, original.intendedOutletY),
      },
      tally,
      turns: [turn(0), turn(3)],
    },
    null,
    2,
  ),
);

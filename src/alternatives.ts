import { analyze } from "./analyze";
import { BASE_WEIGHTS } from "./cost";
import { buildJobProject, type JobInput } from "./job";
import { scoreProject, searchMoves } from "./moves";
import { collectProblems } from "./problems";
import type { FixtureSpec, LayoutFacts, PlannerProblem, Project, RunSpec } from "./types";

export interface LayoutChoice {
  id: string;
  summary: string;
  signature: string;
  red: number;
  amber: number;
  cost: number;
  clashes: number;
  /** The one fact that makes this layout worse or better than the router's pick. */
  fact: string;
  project: Project;
  problems: PlannerProblem[];
}

function cloneJob(job: JobInput): JobInput {
  return {
    ...job,
    fixtures: job.fixtures.map((fixture) => ({ ...fixture })),
    constraints: { ...job.constraints },
    holes: job.holes?.map((hole) => ({ ...hole })),
  };
}

/** Each entry is a different plumbing idea. Cleanout style and vent-riser x are not generators. Joist relief is not part of the idea. */
const GENERATORS: { id: string; prepare: (job: JobInput) => JobInput }[] = [
  { id: "best", prepare: cloneJob },
  { id: "wc-dry", prepare: (job) => ({ ...cloneJob(job), routeOptions: { wcVent: "dry", joistRelief: true } }) },
  { id: "tub-own-bay", prepare: (job) => ({ ...cloneJob(job), routeOptions: { tubJoin: "own-bay", joistRelief: true } }) },
  { id: "tub-downstream", prepare: (job) => ({ ...cloneJob(job), routeOptions: { tubJoin: "other-side", wcVent: "dry", joistRelief: true } }) },
  {
    id: "bath-group",
    prepare: (job) => {
      const next = cloneJob(job);
      next.fixtures = next.fixtures.map((fixture) =>
        fixture.kind === "clothes-washer" || fixture.kind === "lavatory" ? { ...fixture, shareRiser: "none" } : fixture,
      );
      next.routeOptions = { group: "bath", joistRelief: true };
      return next;
    },
  },
  {
    id: "lav-floor",
    prepare: (job) => {
      const next = cloneJob(job);
      next.fixtures = next.fixtures.map((fixture) => (fixture.kind === "lavatory" ? { ...fixture, outlet: "floor" } : fixture));
      next.routeOptions = { joistRelief: true };
      return next;
    },
  },
  { id: "one-stack", prepare: (job) => ({ ...cloneJob(job), routeOptions: { group: "one-stack", joistRelief: true } }) },
  { id: "separate", prepare: (job) => ({ ...cloneJob(job), routeOptions: { shareDrains: false, joistRelief: true } }) },
];

/** The router's pick, then the best layout of each other structural signature. */
export function exploreLayouts(job: JobInput): LayoutChoice[] {
  const built: LayoutChoice[] = [];
  for (const generator of GENERATORS) {
    const next = generator.prepare(job);
    const result = buildJobProject(next);
    if (!result.ok) continue;
    if (generator.id !== "best" && next.router !== "lane") {
      const signature = layoutFacts(result.project).signature;
      const fresh = result.problems.filter((problem) => !/cannot reach the main|can't reach the stack/i.test(problem.message));
      result.problems = searchMoves(result.project, fresh, true, (project) => layoutFacts(project).signature === signature);
    }
    const analysis = analyze(result.project);
    const problems = collectProblems(result.project, analysis, result.problems);
    const facts = layoutFacts(result.project);
    result.project.layout = facts;
    const red = problems.filter((problem) => problem.severity === "fail").length;
    const amber = problems.filter((problem) => problem.severity === "deviation").length;
    const clashes = analysis.crossings.filter((crossing) => crossing.status === "fail").length;
    let cost = scoreProject(result.project, problems);
    if (next.router === "lane") cost += riserRankCost(result.project, result.project.costWeights ?? BASE_WEIGHTS);
    if (cost >= 1e11) {
      let length = 0;
      for (const run of result.project.runs) {
        for (let i = 1; i < run.points.length; i++) {
          const a = run.points[i - 1];
          const b = run.points[i];
          length += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
        }
      }
      const joists = analysis.holes.filter((hole) => hole.memberKind === "joist").length;
      cost = red * 1000 + amber * 18 + clashes * 4000 + joists * 24 + length * 0.01;
    }
    const reason = problems.find((problem) => problem.severity === "fail")?.message ?? "";
    const short = reason.replace(/^[^:]+:\s*/, "");
    built.push({
      id: generator.id,
      summary: red > 0 && short ? `${facts.summary} — ${short}` : facts.summary,
      signature: facts.signature,
      red,
      amber,
      cost,
      clashes,
      fact: "",
      project: result.project,
      problems,
    });
  }
  const pick = built.find((choice) => choice.id === "best") ?? built[0];
  if (pick) {
    for (const choice of built) choice.fact = decidingFact(choice, pick);
  }
  const rank = (choice: LayoutChoice) => choice.red * 1e9 + choice.cost;
  const primary = built.find((choice) => choice.id === "best") ?? built[0];
  if (!primary) return [];
  const bestOf = new Map<string, LayoutChoice>();
  for (const choice of built) {
    if (choice.signature === primary.signature) continue;
    const prev = bestOf.get(choice.signature);
    if (!prev || rank(choice) < rank(prev)) bestOf.set(choice.signature, choice);
  }
  // Prefer the topologies that are different plumbing ideas. Lowest red is the tiebreak inside one signature.
  const preference = ["wc-dry", "tub-own-bay", "bath-group", "lav-floor", "one-stack", "separate", "tub-downstream"];
  const rest: LayoutChoice[] = [];
  const used = new Set<string>();
  for (const id of preference) {
    const named = built.find((item) => item.id === id);
    if (!named || named.signature === primary.signature || used.has(named.signature)) continue;
    const choice = bestOf.get(named.signature) ?? named;
    used.add(choice.signature);
    rest.push(choice);
    if (rest.length === 5) break;
  }
  for (const choice of [...bestOf.values()].sort((a, b) => rank(a) - rank(b))) {
    if (rest.length >= 5 || used.has(choice.signature)) continue;
    used.add(choice.signature);
    rest.push(choice);
  }
  return [primary, ...rest];
}

function decidingFact(choice: LayoutChoice, pick: LayoutChoice): string {
  if (choice.id === pick.id) return "The router's pick.";
  const delta = Math.round(choice.cost - pick.cost);
  const cost = delta >= 0 ? `Cost is ${delta} higher than the pick` : `Cost is ${-delta} lower than the pick`;
  const lead = choice.problems.find((problem) => problem.severity === "fail");
  const because = lead ? lead.message : choice.summary;
  const holes = analyze(choice.project).holes.filter((hole) => hole.memberKind === "joist");
  const bores = holes.length
    ? ` Joist bores: ${holes
        .map((hole) => {
          const tone = hole.status === "fail" ? "red" : hole.status === "pass" ? "within the bore limit" : "amber";
          return `${hole.memberLabel} ${hole.diameterIn.toFixed(2)}" ${tone}`;
        })
        .join("; ")}.`
    : "";
  const clashes = choice.clashes ? ` ${choice.clashes} pipe clash${choice.clashes === 1 ? "" : "es"}.` : " No pipe clashes.";
  return `${because} ${cost}, ${choice.red} red, ${choice.amber} amber.${clashes}${bores}`;
}

function drainOf(project: Project, fixture: FixtureSpec | undefined): RunSpec | undefined {
  return project.runs.find((run) => run.id === fixture?.drainRunId);
}

function gap(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function endsOn(drain: RunSpec, host: RunSpec): boolean {
  const end = drain.points[drain.points.length - 1];
  return !!end && host.points.some((point) => gap(end, point) < 1.6);
}

function shortKind(kind: string): string {
  if (kind === "clothes-washer") return "washer";
  if (kind === "water-closet") return "closet";
  if (kind === "bathtub") return "tub";
  if (kind === "lavatory") return "lavatory";
  return kind.replaceAll("-", " ");
}

/** Structural signature. Cleanout style and the exact vent-riser x are options inside a layout, not a new layout. */
export function layoutFacts(project: Project): LayoutFacts {
  const fixtures = project.fixtures;
  const parent = new Map<string, string>();
  const find = (id: string): string => {
    const next = parent.get(id) ?? id;
    if (next === id) return id;
    const root = find(next);
    parent.set(id, root);
    return root;
  };
  const unite = (a: string, b: string) => parent.set(find(a), find(b));
  for (const fixture of fixtures) parent.set(fixture.id, fixture.id);
  const stack = project.runs.find((run) => run.name === "Shared drain");
  for (const fixture of fixtures) {
    if (fixture.kind === "water-closet") continue;
    const drain = drainOf(project, fixture);
    if (!drain) continue;
    if (stack && (drain.id === stack.id || endsOn(drain, stack))) {
      for (const other of fixtures) {
        if (other.kind === "water-closet" || other.id === fixture.id) continue;
        const otherDrain = drainOf(project, other);
        if (otherDrain && (otherDrain.id === stack.id || endsOn(otherDrain, stack))) unite(fixture.id, other.id);
      }
    }
    for (const other of fixtures) {
      if (other.id === fixture.id || other.kind === "water-closet") continue;
      const otherDrain = drainOf(project, other);
      if (otherDrain && drain.id !== otherDrain.id && endsOn(drain, otherDrain)) unite(fixture.id, other.id);
    }
  }
  const clusters = new Map<string, string[]>();
  for (const fixture of fixtures) {
    if (fixture.kind === "water-closet") continue;
    const key = find(fixture.id);
    clusters.set(key, [...(clusters.get(key) ?? []), shortKind(fixture.kind)]);
  }
  const groups = [...clusters.values()].map((kinds) => kinds.sort().join("+")).sort();
  const sharedGroups = groups.filter((group) => group.includes("+"));
  const shared = sharedGroups.length ? sharedGroups.join(" / ") : "each fixture on its own drain";

  const wc = fixtures.find((fixture) => fixture.kind === "water-closet");
  const wcOwner = fixtures.find((fixture) => fixture.kind !== "water-closet" && wc?.ventRunId && (wc.ventRunId === fixture.ventRunId || wc.ventRunId.includes(fixture.id)));
  const wcVent = !wc?.ventRunId ? "closet unvented" : wcOwner ? `closet wet-vented by the ${shortKind(wcOwner.kind)}` : "closet dry-vented off the closet bend";

  const tub = fixtures.find((fixture) => fixture.kind === "bathtub" || fixture.kind === "shower");
  const tubRun = drainOf(project, tub);
  const wcRun = drainOf(project, wc);
  let tubPath = "no tub";
  if (tub && tubRun && tubRun.points.length > 1) {
    const origin = tubRun.points[0].x;
    const end = tubRun.points[tubRun.points.length - 1];
    const floor = project.floor.topIn;
    let atOrigin = 0;
    let other = 0;
    for (let i = 1; i < tubRun.points.length; i++) {
      const a = tubRun.points[i - 1];
      const b = tubRun.points[i];
      if (a.y >= floor && b.y >= floor) continue;
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      if (Math.abs(a.x - origin) < 12 && Math.abs(b.x - origin) < 12) atOrigin += length;
      else other += length;
    }
    const wcEnd = wcRun?.points[wcRun.points.length - 1]?.z;
    const onStack = !!stack && endsOn(tubRun, stack) && end.z < project.wall.faceIn + wallThick(project) + 4;
    if (onStack) tubPath = "tub ties into the wall stack";
    else if (wcEnd !== undefined && end.z > wcEnd + 8) tubPath = "tub joins the main downstream of the closet";
    else if (atOrigin > 24 && atOrigin >= other) tubPath = "tub stays in its own bay until the main";
    else tubPath = "tub reaches the main from the wall side";
  }

  const lav = fixtures.find((fixture) => fixture.kind === "lavatory");
  const lavRun = drainOf(project, lav);
  const outsideWall = project.wall.faceIn + wallThick(project) + 1;
  const lavFloor = !!lavRun?.points.some((point) => point.y < project.floor.topIn - 0.4 && point.z > outsideWall);
  const lavText = lavFloor ? "lavatory drops through the floor beside the wall" : "lavatory drains in the wall";

  const riserXs = new Set<number>();
  for (const run of project.runs) {
    if (run.service !== "vent" || run.id === "air-stack") continue;
    for (let i = 1; i < run.points.length; i++) {
      const rise = run.points[i].y - run.points[i - 1].y;
      if (rise > 12 && Math.abs(run.points[i].x - run.points[i - 1].x) < 1 && Math.abs(run.points[i].z - run.points[i - 1].z) < 1) {
        riserXs.add(Math.round(run.points[i].x / 8));
      }
    }
  }
  const riserText = riserXs.size <= 1 ? "one vent riser" : `${riserXs.size} vent risers`;
  let ventHigh = 0;
  if (project.lane) {
    for (const run of project.runs) {
      if (run.service !== "vent" || run.id === "air-stack") continue;
      for (let i = 1; i < run.points.length; i++) {
        const plan = Math.hypot(run.points[i].x - run.points[i - 1].x, run.points[i].z - run.points[i - 1].z);
        if (plan > 6) ventHigh = Math.max(ventHigh, run.points[i].y, run.points[i - 1].y);
      }
    }
  }
  const ventBand = ventHigh > 70 ? "vents near the ceiling" : ventHigh > 0 ? "vents above the flood rim" : "";
  const groupSentence = shared === "each fixture on its own drain" ? "Each fixture keeps its own drain" : shared.replaceAll("+", " and ");
  const summary = [groupSentence, wcVent, tubPath, lavFloor ? lavText : "", riserText, ventBand]
    .filter((part) => part.length > 0)
    .join(". ");
  const signature = [shared, wcVent, tubPath, lavText, riserText, ventBand].filter((part) => part.length > 0).join("|");
  return { signature, summary, shared, drop: tubPath, wetVent: wcVent, risers: riserText, tubHeading: tubPath, cleanout: "" };
}

/** Extra cost for each riser past the first, plus the rise itself, so a taller second stack ranks lower. */
function riserRankCost(project: Project, weights = BASE_WEIGHTS): number {
  const xs = new Set<number>();
  let inches = 0;
  for (const run of project.runs) {
    if (run.service !== "vent" || run.id === "air-stack") continue;
    for (let i = 1; i < run.points.length; i++) {
      const rise = run.points[i].y - run.points[i - 1].y;
      const plan = Math.hypot(run.points[i].x - run.points[i - 1].x, run.points[i].z - run.points[i - 1].z);
      if (rise > 12 && plan < 1.2) {
        xs.add(Math.round(run.points[i].x / 8));
        inches += rise;
      }
    }
  }
  return Math.max(0, xs.size - 1) * weights.riser + inches * weights.riserInch;
}

function wallThick(project: Project): number {
  return project.wall.studKind === "2x6" ? 5.5 : 3.5;
}

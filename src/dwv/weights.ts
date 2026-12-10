import { analyze } from "../analyze";
import { weightSets, type CostWeights } from "../cost";
import { buildJobProject, type JobInput } from "../job";
import type { Project } from "../types";
import { type GraphHit } from "./graph";
import { evaluateDwv } from "./rules";
import { offAxisPenetrations } from "./square";

export interface WeightRow {
  variant: string;
  router: "lane" | "classic";
  set: string;
  plan: "base" | "moved";
  red: number;
  amber: number;
  rules: Map<string, { red: number; amber: number }>;
  signature: string;
  /** Horizontal drain branches rolled under 22.5°. Any entry here is a bug, even when it is stable across weights. */
  lowRolls: string[];
  /** Joist, stud, or plate crossings more than 2° off square. Any entry here is a bug, even when it is stable across weights. */
  skews: string[];
  /** Elbows added so a bore stays square, and bays too short to hold them. */
  squareNotes: string[];
}

export interface WeightFlip {
  variant: string;
  router: "lane" | "classic";
  ruleId: string;
  baseRed: number;
  otherSet: string;
  otherRed: number;
}

function tally(hits: GraphHit[]): Map<string, { red: number; amber: number }> {
  const rules = new Map<string, { red: number; amber: number }>();
  for (const hit of hits) {
    if (hit.status !== "red" && hit.status !== "amber") continue;
    const row = rules.get(hit.ruleId) ?? { red: 0, amber: 0 };
    if (hit.status === "red") row.red += 1;
    else row.amber += 1;
    rules.set(hit.ruleId, row);
  }
  return rules;
}

function planSignature(project: Project): string {
  return project.runs
    .map((run) => `${run.id}:${run.points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)},${point.z.toFixed(1)}`).join(" ")}`)
    .join("|");
}

function measure(name: string, router: "lane" | "classic", set: string, job: JobInput, weights: CostWeights | undefined, baseSignature: string): WeightRow {
  const next: JobInput = { ...structuredClone(job), router, costWeights: weights };
  const built = buildJobProject(next);
  if (!built.ok) {
    return {
      variant: name,
      router,
      set,
      plan: "base",
      red: 1,
      amber: 0,
      rules: new Map([["build", { red: 1, amber: 0 }]]),
      signature: "fail",
      lowRolls: [],
      skews: [],
      squareNotes: [],
    };
  }
  const report = evaluateDwv(built.project, analyze(built.project));
  const hits = report.hits;
  const lowRolls = report.graph.nodes
    .filter((node) => node.roll?.takeoff === "drain" && Math.abs(node.roll.hostAxis.y) < 0.45 && node.roll.rollDeg < 22.5)
    .map((node) => `${node.name} rolled ${node.roll?.rollDeg}°`);
  const rules = tally(hits);
  let red = 0;
  let amber = 0;
  for (const counts of rules.values()) {
    red += counts.red;
    amber += counts.amber;
  }
  const signature = planSignature(built.project);
  return {
    variant: name,
    router,
    set,
    plan: set === "base" || signature === baseSignature ? "base" : "moved",
    red,
    amber,
    rules,
    signature,
    lowRolls,
    skews: offAxisPenetrations(built.project),
    squareNotes: set === "base" ? (built.project.routeChoices?.square ?? []) : [],
  };
}

/** Thomas plus v1–v20, both routers, the base weights and four seeded sets. */
export function compareWeights(cases: { name: string; job: JobInput }[]): { rows: WeightRow[]; flips: WeightFlip[] } {
  const sets = weightSets();
  const rows: WeightRow[] = [];
  const flips: WeightFlip[] = [];
  for (const item of cases) {
    for (const router of ["lane", "classic"] as const) {
      const origin = measure(item.name, router, "base", item.job, undefined, "");
      rows.push(origin);
      for (const set of sets) {
        if (set.name === "base") continue;
        const row = measure(item.name, router, set.name, item.job, set.weights, origin.signature);
        rows.push(row);
        const ids = new Set([...origin.rules.keys(), ...row.rules.keys()]);
        for (const ruleId of ids) {
          const baseRed = origin.rules.get(ruleId)?.red ?? 0;
          const otherRed = row.rules.get(ruleId)?.red ?? 0;
          if (baseRed !== otherRed) flips.push({ variant: item.name, router, ruleId, baseRed, otherSet: set.name, otherRed });
        }
      }
    }
  }
  return { rows, flips };
}

function ruleCells(rules: Map<string, { red: number; amber: number }>): string {
  return [...rules.entries()]
    .filter(([, counts]) => counts.red > 0 || counts.amber > 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, counts]) => `${id} ${counts.red}/${counts.amber}`)
    .join(", ");
}

export function formatWeightTable(rows: WeightRow[], flips: WeightFlip[]): string {
  const header = "variant  router   set       plan   red  amber  rules";
  const lines = rows.map((row) => {
    return `${row.variant.padEnd(8)} ${row.router.padEnd(8)} ${row.set.padEnd(9)} ${row.plan.padEnd(6)} ${String(row.red).padStart(3)} ${String(row.amber).padStart(5)}  ${ruleCells(row.rules)}`;
  });
  const lows = rows.filter((row) => row.lowRolls.length);
  const lowNote = lows.length
    ? `\nrolls under 22.5° (${lows.length}):\n${lows.map((row) => `  ${row.variant} ${row.router} ${row.set}: ${row.lowRolls.join("; ")}`).join("\n")}`
    : "\nrolls under 22.5°: none";
  const skews = rows.filter((row) => row.skews.length);
  const skewNote = skews.length
    ? `\noff-axis penetrations (${skews.length}):\n${skews.map((row) => `  ${row.variant} ${row.router} ${row.set}: ${row.skews.join("; ")}`).join("\n")}`
    : "\noff-axis penetrations: none";
  const noted = rows.filter((row) => row.squareNotes.length);
  const squareNote = noted.length
    ? `\nsquare bores:\n${noted.map((row) => `  ${row.variant} ${row.router}: ${row.squareNotes.join(" | ")}`).join("\n")}`
    : "\nsquare bores: no extra fittings";
  const bugs = flips.length
    ? ["", "Weight-only reds (a rule that is clean under one weight set and red under another):", ...flips.map((flip) => `  ${flip.variant} ${flip.router} ${flip.ruleId}: base ${flip.baseRed}, ${flip.otherSet} ${flip.otherRed}`)]
    : ["", "No rule flipped between the base weights and a perturbed set. A red that is present in every set is a hard constraint, not a cost."];
  return [header, ...lines, ...bugs, lowNote, skewNote, squareNote].join("\n");
}

import { framingIssues } from "./envelope";
import { buildMembers, studCenters, wallThickness } from "./framing";
import { segmentUsesExistingHole } from "./openings";
import { PIPE_OD } from "./data/fittings";
import { formatSlope, segmentBox, v } from "./geom";
import { obstaclePassages } from "./obstacles";
import { fittingVerdictShape, gradeDrainSlope, pipeBodyRadius, pointAlong } from "./route";
import { openVentEnds } from "./vent-ends";
import { wcStackReport } from "./wc-stack";
import type {
  Analysis,
  ExplainRequest,
  FixtureKind,
  Nominal,
  ProfileId,
  Project,
  RuleHit,
  RuleStatus,
} from "./types";

/**
 * Rules paraphrase the section. They do not quote the code.
 * Default profile is the 2021 UPC as adopted in Washington (WAC 51-56),
 * effective March 15, 2024. Chapters 12 and 14 are not adopted. The drainage
 * sections used here were not amended in the WAC text that was checked.
 * Structural checks are IRC framing rules, which Washington uses for houses,
 * and they are a separate category from the plumbing rules.
 */

export interface DfuEntry {
  dfu: number;
  trap: Nominal;
  /** Some fixtures need a larger drain than the trap. */
  minDrain: Nominal;
  label: string;
}

const DFU: Record<FixtureKind, { private: DfuEntry; public: DfuEntry }> = {
  lavatory: {
    private: { dfu: 1, trap: 1.25, minDrain: 1.25, label: "lavatory" },
    public: { dfu: 1, trap: 1.25, minDrain: 1.25, label: "lavatory" },
  },
  "water-closet": {
    private: { dfu: 3, trap: 3, minDrain: 3, label: "1.6 gpf gravity water closet" },
    public: { dfu: 4, trap: 3, minDrain: 3, label: "1.6 gpf gravity water closet" },
  },
  "clothes-washer": {
    private: { dfu: 3, trap: 2, minDrain: 2, label: "domestic clothes washer" },
    public: { dfu: 3, trap: 2, minDrain: 2, label: "domestic clothes washer" },
  },
  bathtub: {
    private: { dfu: 2, trap: 1.5, minDrain: 1.5, label: "bathtub" },
    public: { dfu: 2, trap: 1.5, minDrain: 1.5, label: "bathtub" },
  },
  "kitchen-sink": {
    private: { dfu: 2, trap: 1.5, minDrain: 2, label: "domestic kitchen sink" },
    public: { dfu: 2, trap: 1.5, minDrain: 2, label: "domestic kitchen sink" },
  },
  shower: {
    private: { dfu: 2, trap: 2, minDrain: 2, label: "shower" },
    public: { dfu: 2, trap: 2, minDrain: 2, label: "shower" },
  },
  "floor-drain": {
    private: { dfu: 0, trap: 2, minDrain: 2, label: "floor drain" },
    public: { dfu: 0, trap: 2, minDrain: 2, label: "floor drain" },
  },
};

export function dfuFor(kind: FixtureKind, occupancy: "private" | "public"): DfuEntry {
  return DFU[kind][occupancy];
}

/** UPC Table 703.2 rows this prototype uses. Read from the UpCodes display of the 2021 table on 2026-12-06. */
export const UPC_703_2 = {
  source: "UPC 2021 Table 703.2 via UpCodes, checked 2026-12-06",
  horizontalDfu: { 1.25: 1, 1.5: 1, 2: 8, 3: 35, 4: 216 } as Record<Nominal, number>,
  verticalDfu: { 1.25: 1, 1.5: 2, 2: 16, 3: 48, 4: 256 } as Record<Nominal, number>,
  ventDfu: { 1.25: 1, 1.5: 8, 2: 24, 3: 84, 4: 256 } as Record<Nominal, number>,
  ventLengthFt: { 1.25: 45, 1.5: 60, 2: 120, 3: 212, 4: 300 } as Record<Nominal, number>,
  /** 2" drainage does not take a water closet. 3" takes at most five. */
  maxWaterClosets: { 1.25: 0, 1.5: 0, 2: 0, 3: 5, 4: 5 } as Record<Nominal, number>,
};

/** UPC Table 1002.2, inches. Water closets use the 6 ft note instead. */
export const UPC_TRAP_ARM = {
  source: "UPC 2021 Table 1002.2 via UpCodes, checked 2026-12-06",
  minIn: { 1.25: 2.5, 1.5: 3, 2: 4, 3: 6, 4: 8 } as Record<Nominal, number>,
  maxIn: { 1.25: 30, 1.5: 42, 2: 60, 3: 72, 4: 120 } as Record<Nominal, number>,
  waterClosetMaxIn: 72,
};

/**
 * IPC trap-to-vent distances, used only by the IRC profile.
 * Taken from a secondary write-up of IPC Table 909.1, not from the ICC page itself.
 */
export const IRC_TRAP_ARM_UNVERIFIED = {
  maxIn: { 1.25: 60, 1.5: 72, 2: 96, 3: 144, 4: 192 } as Record<Nominal, number>,
};

function hit(partial: Omit<RuleHit, "explainRequest"> & { facts?: ExplainRequest["facts"] }): RuleHit {
  const facts = partial.facts ?? partial.inputs;
  const explainRequest: ExplainRequest = {
    kind: partial.category === "dwv" ? "dwv-rule" : "structural-rule",
    ruleId: partial.ruleId,
    section: partial.section,
    status: partial.status,
    subjectId: partial.subjectId,
    facts,
  };
  return { ...partial, explainRequest };
}

function profiles(project: Project): ProfileId[] {
  return [project.profile];
}

export function evaluateRules(project: Project, analysis: Pick<Analysis, "built" | "holes" | "budgets" | "crossings">): RuleHit[] {
  const hits: RuleHit[] = [];
  hits.push(...slopeRules(project, analysis));
  const tie = wcTieRule(project);
  if (tie) hits.push(tie);
  hits.push(...obstacleRules(project, analysis.built));
  hits.push(...dfuRules(project, analysis));
  hits.push(...trapRules(project, analysis));
  hits.push(...fittingRules(project, analysis));
  hits.push(...ventRules(project, analysis));
  hits.push(...ventCavityRules(project, analysis));
  hits.push(...ventPathRules(project));
  hits.push(...undeclaredPenetrationRules(project, analysis));
  hits.push(...studClearanceRules(project, analysis));
  hits.push(...framingRules(project));
  hits.push(...structuralRules(project, analysis));
  return hits;
}

function worstSegmentText(budget: Analysis["budgets"][number]): string {
  const segment = budget.worstSegment;
  if (!segment) return "";
  const at = segment.at;
  return ` The worst segment is ${formatSlope(segment.slopeInPerFt)} over ${segment.planIn.toFixed(1)}", starting at (${at.x.toFixed(1)}, ${at.y.toFixed(1)}, ${at.z.toFixed(1)}).`;
}

function slopeRules(project: Project, analysis: Pick<Analysis, "budgets">): RuleHit[] {
  const upc = project.profile === "upc-wa";
  return analysis.budgets.map((budget) => {
    const run = project.runs.find((item) => item.id === budget.runId);
    const size = run?.size ?? 2;
    const slope = budget.drainageSlopeInPerFt ?? budget.slopeInPerFt;
    const segmentSlope = budget.worstSegment?.slopeInPerFt;
    const averageGrade = gradeDrainSlope(size, slope, upc);
    const segmentGrade = segmentSlope === undefined ? "pass" : gradeDrainSlope(size, segmentSlope, upc);
    const rank = { pass: 0, warn: 1, deviation: 2, fail: 3 };
    const status: RuleStatus = rank[averageGrade] >= rank[segmentGrade] ? averageGrade : segmentGrade;
    const where = worstSegmentText(budget);
    const followsHoles =
      run !== undefined &&
      run.points.some((point, index) => index > 0 && segmentUsesExistingHole(project, run.points[index - 1], point, run.size));
    const figures = [slope, ...(segmentSlope === undefined ? [] : [segmentSlope])];
    let explanation = `This horizontal drain averages ${formatSlope(slope)}.${where}`;
    let unverified = false;
    if (status === "fail" && upc && size < 4 && followsHoles && figures.every((value) => value + 1e-4 >= 0.2)) {
      const statusOverride: RuleStatus = "deviation";
      const short = Math.max(0, 0.25 - Math.min(slope, segmentSlope ?? slope));
      explanation = `This drain follows existing holes at ${formatSlope(Math.min(slope, segmentSlope ?? slope))}, ${formatSlope(short)} under 1/4 in/ft.${where} The holes were already drilled, so a miss this small is a deviation rather than a failure.`;
      return hit({
        ruleId: "dwv.slope",
        category: "dwv",
        profiles: profiles(project),
        section: "UPC 708.1",
        title: "Minimum slope",
        status: statusOverride,
        subjectId: budget.runId,
        explanation,
        inputs: {
          size,
          slopeInPerFt: Number(slope.toFixed(4)),
          worstSegmentInPerFt: segmentSlope === undefined ? null : Number(segmentSlope.toFixed(4)),
          required: 0.25,
        },
        unverified: false,
      });
    }
    if (status === "fail") {
      explanation = upc
        ? size >= 4
          ? `The worst of the run average and its segments is below 1/8 in/ft.${where} Even the relaxed slope for 4 inch and larger pipe is 1/8 in/ft.`
          : `The worst of the drainage slope and its segments is below 0.24 in/ft.${where} Under the UPC the minimum slope is 1/4 in/ft. From 0.24 in/ft up to 1/4 in/ft is a deviation. Below 0.24 in/ft it fails. The 1/8 in/ft relief is written for pipe 4 inches and larger, not for this size.`
        : `The worst of the run average and its segments is flatter than the IPC minimum.${where} The IRC profile uses 1/4 in/ft up through 2-1/2 inch pipe, and 1/8 in/ft from 3 inch through 6 inch. That table was not re-opened for this build, so the threshold is marked unverified.`;
      if (!upc) unverified = true;
    } else if (status === "deviation") {
      explanation = `This drain's drainage slope is ${formatSlope(slope)}.${where} From 0.24 in/ft up to 1/4 in/ft is a UPC deviation. Below 0.24 in/ft it fails.`;
    } else if (status === "warn" && upc && size >= 4) {
      explanation = `Pipe 4 inches and larger may drop to 1/8 in/ft when a quarter-inch slope is impractical and the authority having jurisdiction agrees. This run is in that band.${where}`;
    } else if (!upc) {
      unverified = true;
      explanation =
        size >= 3 && slope + 1e-6 < 0.25
          ? `3 inch and larger pipe is being checked against an 1/8 in/ft minimum from the IPC slope table.${where} That table was not re-opened here, so treat the pass as unverified.`
          : `The run is at least 1/4 in/ft.${where} The IRC/IPC slope table was not re-opened for this build.`;
    } else {
      explanation = `The run meets the ${formatSlope(0.25)} minimum slope.${where}`;
    }
    return hit({
      ruleId: "dwv.slope",
      category: "dwv",
      profiles: profiles(project),
      section: upc ? "UPC 708.1" : "IPC 704.1",
      title: "Minimum slope",
      status,
      subjectId: budget.runId,
      explanation,
      inputs: {
        size,
        slopeInPerFt: Number(slope.toFixed(4)),
        worstSegmentInPerFt: segmentSlope === undefined ? null : Number(segmentSlope.toFixed(4)),
        required: upc && size < 4 ? 0.25 : upc ? 0.125 : size >= 3 ? 0.125 : 0.25,
      },
      unverified,
    });
  });
}

function wcTieRule(project: Project): RuleHit | null {
  const stack = wcStackReport(project);
  if (!stack) return null;
  const fixture = project.fixtures.find((item) => item.kind === "water-closet");
  const status: RuleStatus = stack.marginIn < -0.05 ? "fail" : stack.marginIn < 0.5 ? "deviation" : "pass";
  return hit({
    ruleId: "dwv.wc-tie",
    category: "dwv",
    profiles: profiles(project),
    section: "UPC 708.1",
    title: "Water closet tie-in",
    status,
    subjectId: fixture?.drainRunId ?? "water-closet",
    explanation: stack.note,
    inputs: {
      outletCenterY: Number(stack.outletCenterY.toFixed(3)),
      planIn: Number(stack.planIn.toFixed(2)),
      requiredCenterY: Number(stack.requiredCenterY.toFixed(3)),
      mainCenterY: Number(stack.mainCenterY.toFixed(3)),
      marginIn: Number(stack.marginIn.toFixed(3)),
      shortfallIn: Number(stack.shortfallIn.toFixed(3)),
    },
    unverified: false,
  });
}

function obstacleRules(project: Project, built: Analysis["built"]): RuleHit[] {
  return obstaclePassages(project, built, (run, at) => pipeBodyRadius(project, run, at))
    .filter((passage) => passage.marginIn < -0.05)
    .map((passage) =>
      hit({
        ruleId: "dwv.obstacle",
        category: "dwv",
        profiles: profiles(project),
        section: "IRC R502.8",
        title: "Framing obstacle",
        status: "fail",
        subjectId: passage.runId,
        explanation:
          `${passage.label} is in the way. The centerline is ${passage.centerY.toFixed(2)}" and has to be at or above ${passage.limitY.toFixed(2)}" ` +
          `to clear the piece and the ${project.pipeClearanceIn}" pipe gap. It is ${(-passage.marginIn).toFixed(2)}" low.`,
        inputs: {
          centerY: Number(passage.centerY.toFixed(3)),
          limitY: Number(passage.limitY.toFixed(3)),
          marginIn: Number(passage.marginIn.toFixed(3)),
        },
        unverified: false,
      }),
    );
}

function mainIsVertical(main: Project["runs"][number] | undefined): boolean {
  if (!main || main.points.length < 2) return false;
  const a = main.points[0];
  const b = main.points[main.points.length - 1];
  return Math.abs(b.y - a.y) > Math.hypot(b.x - a.x, b.z - a.z);
}

/** Table 703.2 sizes a horizontal drain that picks up more than one fixture. A solo trap arm uses Table 702.1. */
function drainServesOneFixture(project: Project, fixture: Project["fixtures"][number]): boolean {
  if (project.fixtures.some((other) => other.id !== fixture.id && other.drainRunId === fixture.drainRunId)) return false;
  const drain = project.runs.find((run) => run.id === fixture.drainRunId);
  if (!drain) return true;
  for (const run of project.runs) {
    if (run.service !== "drain" || run.id === drain.id || run.points.length < 1) continue;
    const end = run.points[run.points.length - 1];
    for (let i = 1; i < drain.points.length; i++) {
      const a = drain.points[i - 1];
      const b = drain.points[i];
      const abx = b.x - a.x;
      const aby = b.y - a.y;
      const abz = b.z - a.z;
      const ab2 = abx * abx + aby * aby + abz * abz;
      const t = ab2 < 1e-9 ? 0 : Math.max(0, Math.min(1, ((end.x - a.x) * abx + (end.y - a.y) * aby + (end.z - a.z) * abz) / ab2));
      const gap = Math.hypot(a.x + abx * t - end.x, a.y + aby * t - end.y, a.z + abz * t - end.z);
      if (gap < 1.5) return false;
    }
  }
  return true;
}

function dfuRules(project: Project, analysis: Pick<Analysis, "built">): RuleHit[] {
  const hits: RuleHit[] = [];
  let total = 0;
  let closets = 0;
  for (const fixture of project.fixtures) {
    const entry = dfuFor(fixture.kind, fixture.occupancy);
    total += entry.dfu;
    if (fixture.kind === "water-closet") closets += 1;
    const drain = project.runs.find((run) => run.id === fixture.drainRunId);
    const size = drain?.size ?? entry.minDrain;
    const cap = UPC_703_2.horizontalDfu[size];
    const wcCap = UPC_703_2.maxWaterClosets[size];
    const solo = drainServesOneFixture(project, fixture);
    let status: RuleStatus = "pass";
    let explanation = solo
      ? `${fixture.name} is ${entry.dfu} DFU on its own ${size}" trap arm. Table 702.1 sizes that arm. Table 703.2 applies when the horizontal drain picks up more than one fixture.`
      : `${fixture.name} is ${entry.dfu} DFU on a ${size}" horizontal drain. The table allows ${cap} DFU on that size.`;
    if (!solo && entry.dfu > cap) {
      status = "fail";
      explanation = `${fixture.name} is ${entry.dfu} DFU and a ${size}" horizontal drain is tabulated for ${cap}.`;
    }
    if (!solo && fixture.kind === "water-closet" && closets > wcCap) {
      status = "fail";
      explanation = `A ${size}" drain is not tabulated for this many water closets.`;
    }
    if (size < entry.minDrain) {
      status = "fail";
      explanation = `${entry.label} is carried here on ${size}" pipe. The fixture table's minimum drain for it is ${entry.minDrain}".`;
    }
    hits.push(
      hit({
        ruleId: "dwv.horizontal-dfu",
        category: "dwv",
        profiles: profiles(project),
        section: "UPC Table 702.1 / Table 703.2",
        title: "Fixture units on a horizontal drain",
        status,
        subjectId: fixture.id,
        explanation,
        inputs: { dfu: entry.dfu, size, horizontalCap: cap, minDrain: entry.minDrain },
        unverified: project.profile === "irc",
      }),
    );
  }
  const main = project.runs.find((run) => run.id === "main-drain");
  const mainVertical = mainIsVertical(main);
  const stackSize = mainVertical && main ? main.size : project.stack.size;
  const stackCap = UPC_703_2.verticalDfu[stackSize];
  const stackWc = UPC_703_2.maxWaterClosets[stackSize];
  let stackStatus: RuleStatus = "pass";
  let stackText = mainVertical
    ? `The stack carries ${total} DFU and ${closets} water closet(s). A ${stackSize}" vertical pipe is tabulated for ${stackCap} DFU.`
    : `The main is a ${main?.size ?? project.stack.size}" horizontal drain. The ${project.stack.size}" air stack is a vent, so the vertical drainage-stack table is not applied to it.`;
  if (mainVertical && (total > stackCap || closets > stackWc)) {
    stackStatus = "fail";
    stackText = `The stack is over the tabulated load for ${stackSize}" vertical pipe (${stackCap} DFU, and a limit on water closets).`;
  }
  hits.push(
    hit({
      ruleId: "dwv.stack-dfu",
      category: "dwv",
      profiles: profiles(project),
      section: "UPC Table 703.2",
      title: "Fixture units on the stack",
      status: stackStatus,
      subjectId: "stack",
      explanation: stackText,
      inputs: { totalDfu: total, waterClosets: closets, stack: stackSize, verticalCap: stackCap },
      unverified: project.profile === "irc",
    }),
  );
  void analysis;
  return hits;
}

function trapRules(project: Project, analysis: Pick<Analysis, "built">): RuleHit[] {
  return project.fixtures.map((fixture) => {
    const ventRun = project.runs.find((run) => run.id === fixture.ventRunId);
    if (!ventRun || ventRun.service !== "vent") {
      return hit({
        ruleId: "dwv.trap-arm",
        category: "dwv",
        profiles: profiles(project),
        section: project.profile === "upc-wa" ? "UPC 1002.2" : "IPC Table 909.1",
        title: "Trap arm length",
        status: "fail",
        subjectId: fixture.id,
        explanation: `${fixture.name} has no vent. The trap has to reach a vent that starts on this drain and ends at the stack, another vent, or open air.`,
        inputs: { developedIn: 0, minIn: 0, maxIn: 0 },
        unverified: project.profile !== "upc-wa",
      });
    }
    const drain = analysis.built.find((run) => run.spec.id === fixture.drainRunId);
    const full = drain ? pointAlong(drain.spec.points, fixture.ventTie) : 0;
    const fromWeir = drain?.spec.armFrom && fixture.kind !== "water-closet" ? pointAlong(drain.spec.points, drain.spec.armFrom) : 0;
    const developed = Math.max(0, full - fromWeir);
    const entry = dfuFor(fixture.kind, fixture.occupancy);
    const size = drain?.spec.size ?? entry.trap;
    const upc = project.profile === "upc-wa";
    const max = fixture.kind === "water-closet" ? UPC_TRAP_ARM.waterClosetMaxIn : upc ? UPC_TRAP_ARM.maxIn[size] : IRC_TRAP_ARM_UNVERIFIED.maxIn[size];
    const min = fixture.kind === "water-closet" ? 0 : upc ? UPC_TRAP_ARM.minIn[size] : size * 2;
    let status: RuleStatus = "pass";
    let explanation =
      fixture.kind === "water-closet"
        ? `Developed length from the flange to the vent is ${developed.toFixed(1)}". The water-closet note caps that at 6 ft.`
        : `Developed length from the weir to the vent is ${developed.toFixed(1)}". The table band for ${size}" is ${min}" to ${max}".`;
    if (developed > max + 0.5) {
      status = "fail";
      explanation = `The vent is ${developed.toFixed(1)}" from the trap, past the ${max}" maximum for this size.`;
    } else if (fixture.kind !== "water-closet" && developed + 0.2 < min) {
      status = "fail";
      explanation = `The trap arm is ${developed.toFixed(1)}", shorter than the ${min}" minimum. The vent is too close to the trap.`;
    }
    return hit({
      ruleId: "dwv.trap-arm",
      category: "dwv",
      profiles: profiles(project),
      section: upc ? "UPC 1002.2" : "IPC Table 909.1",
      title: "Trap arm length",
      status,
      subjectId: fixture.id,
      explanation,
      inputs: { developedIn: Number(developed.toFixed(2)), minIn: min, maxIn: max, size },
      unverified: !upc,
    });
  });
}

function fittingRules(project: Project, analysis: Pick<Analysis, "built">): RuleHit[] {
  const hits: RuleHit[] = [];
  for (const run of analysis.built) {
    if (run.spec.service !== "drain" || run.spec.id === "stack") continue;
    for (const fitting of run.fittings) {
      const shape = fittingVerdictShape(fitting);
      const section = project.profile === "upc-wa" ? "UPC 706.2 / 706.3 / 706.4" : "IPC Table 706.3";
      let explanation = fitting.note;
      let status: RuleStatus = shape;
      if (project.profile === "irc" && fitting.catalogId === "quarter-bend") {
        const small = run.spec.size <= 2;
        if (fitting.dirClass === "H-V") status = "pass";
        else status = small ? "pass" : "fail";
        explanation = small
          ? "The IRC/IPC fitting table allows a quarter bend on a 2 inch or smaller fixture drain for this turn."
          : "The IRC/IPC fitting table limits a quarter bend on vertical-to-horizontal and horizontal-to-horizontal turns to a 2 inch or smaller fixture drain.";
      } else if (fitting.catalogId.startsWith("san-tee") && fitting.dirClass !== "H-V") {
        explanation =
          "A sanitary tee is for a horizontal branch into a vertical barrel. It is the wrong pattern when both pipes are horizontal, or when a vertical pipe turns onto a horizontal drain.";
      } else if (fitting.catalogId === "quarter-bend" && fitting.dirClass === "H-H") {
        explanation = fitting.note
          ? fitting.note
          : "A single 90 on a horizontal drain is not the pattern the UPC names for horizontal-to-horizontal flow. Use a wye, a combo, a long-sweep quarter bend, or two smaller bends.";
        status = "fail";
      } else if (fitting.catalogId === "long-sweep" && fitting.dirClass === "H-H") {
        explanation =
          fitting.note ||
          "UPC 706.4 allows another fitting of equivalent sweep. A long-sweep quarter bend is that fitting for a horizontal 90.";
        status = fitting.illegal ? "fail" : "pass";
      } else if (fitting.catalogId === "long-sweep" && fitting.dirClass === "V-H" && project.profile === "upc-wa") {
        explanation =
          "Vertical into horizontal is written as a wye or a combo, or another fitting of equivalent sweep that the authority accepts. A long-sweep quarter bend is the usual stack base, but it is not named in that sentence, so this stays a warning.";
        status = "warn";
      } else if (fitting.catalogId === "closet-bend") {
        explanation = "The closet bend is the fixture fitting that turns the water closet down into the branch.";
        status = "pass";
      } else if (shape === "pass") {
        explanation = `${fitting.catalogId} on a ${fitting.dirClass} turn matches the patterns used for that change of direction.`;
      }
      hits.push(
        hit({
          ruleId: "dwv.fitting-direction",
          category: "dwv",
          profiles: profiles(project),
          section,
          title: "Fitting for the change of direction",
          status,
          subjectId: fitting.id,
          explanation,
          inputs: {
            catalogId: fitting.catalogId,
            dirClass: fitting.dirClass,
            angleDeg: Number(fitting.angleDeg.toFixed(1)),
            size: fitting.sizeLabel,
          },
          unverified: false,
        }),
      );
    }
  }
  return hits;
}

function ventPathRules(project: Project): RuleHit[] {
  return openVentEnds(project).map((open) => {
    const start = open.start ? `starts on a ${open.start}` : "does not start on a trap or drain";
    const end = open.end ? `ends on a ${open.end}` : "does not end on the stack, another vent, or open air above the roof";
    return hit({
      ruleId: "dwv.vent-path",
      category: "dwv",
      profiles: profiles(project),
      section: "UPC 905.1",
      title: "Vent runs from the trap to the stack",
      status: "fail",
      subjectId: open.id,
      explanation: `${open.name} ${start}, and it ${end}. A vent has to start at the fixture trap or drain and end at the stack, another vent, or open air above the roof.`,
      inputs: { runId: open.id, start: open.start, end: open.end },
      unverified: false,
    });
  });
}

function pointToBox(point: { x: number; y: number; z: number }, box: { min: { x: number; y: number; z: number }; max: { x: number; y: number; z: number } }): number {
  const dx = Math.max(box.min.x - point.x, 0, point.x - box.max.x);
  const dy = Math.max(box.min.y - point.y, 0, point.y - box.max.y);
  const dz = Math.max(box.min.z - point.z, 0, point.z - box.max.z);
  return Math.hypot(dx, dy, dz);
}

/** A pipe body that cuts a joist, stud, plate, or block without a centerline bore is a collision, for vents and drains alike. */
function undeclaredPenetrationRules(project: Project, analysis: Pick<Analysis, "built">): RuleHit[] {
  const members = buildMembers(project).filter(
    (member) => member.kind === "joist" || member.kind === "stud" || member.kind === "plate" || member.kind === "blocking",
  );
  const hits: RuleHit[] = [];
  const seen = new Set<string>();
  for (const run of analysis.built) {
    if (run.spec.existing || run.spec.id === "air-stack") continue;
    for (const segment of run.segments) {
      const samples = 8;
      for (const member of members) {
        if (segmentBox(segment.a, segment.b, member.box, 0.05)) continue;
        let closest = Infinity;
        let at = segment.a;
        for (let i = 0; i <= samples; i++) {
          const t = i / samples;
          const point = v(
            segment.a.x + (segment.b.x - segment.a.x) * t,
            segment.a.y + (segment.b.y - segment.a.y) * t,
            segment.a.z + (segment.b.z - segment.a.z) * t,
          );
          const gap = pointToBox(point, member.box);
          if (gap < closest) {
            closest = gap;
            at = point;
          }
        }
        const radius = pipeBodyRadius(project, run, at);
        if (closest >= radius - 0.05) continue;
        const key = `${run.spec.id}:${member.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        hits.push(
          hit({
            ruleId: "dwv.undeclared-penetration",
            category: "dwv",
            profiles: profiles(project),
            section: "Layout",
            title: "Pipe through framing without a bore",
            status: "fail",
            subjectId: run.spec.id,
            explanation: `${run.spec.name} passes through ${member.label} with no bore. The pipe's outside hits the member and no hole was declared.`,
            inputs: { member: member.label, gapIn: Number(closest.toFixed(2)), radiusIn: Number(radius.toFixed(2)) },
            unverified: false,
          }),
        );
      }
    }
  }
  return hits;
}

/** Vertical pipe in a stud bay, measured from the hub or barrel outside to the stud face. */
function studClearanceRules(project: Project, analysis: Pick<Analysis, "built">): RuleHit[] {
  const minimum = project.constraints?.minPipeToStudClearanceIn ?? 1;
  const centers = studCenters(project.wall);
  const half = 0.75;
  const hits: RuleHit[] = [];
  const seen = new Set<string>();
  for (const run of analysis.built) {
    if (run.spec.existing || run.spec.id === "air-stack") continue;
    for (let i = 1; i < run.spec.points.length; i++) {
      const a = run.spec.points[i - 1];
      const b = run.spec.points[i];
      if (Math.hypot(b.x - a.x, b.z - a.z) > 0.6) continue;
      if (Math.max(a.y, b.y) < project.floor.topIn + 1.5) continue;
      const x = (a.x + b.x) / 2;
      const y = (a.y + b.y) / 2;
      let nearest = Infinity;
      let which = 0;
      let center = 0;
      centers.forEach((stud, index) => {
        const gap = Math.abs(x - stud);
        if (gap < nearest) {
          nearest = gap;
          which = index + 1;
          center = stud;
        }
      });
      if (nearest <= half + 0.05) continue;
      const radius = pipeBodyRadius(project, run, v(x, y, (a.z + b.z) / 2));
      const faceGap = nearest - half - radius;
      if (faceGap >= minimum - 1e-6) continue;
      const key = `${run.spec.id}:${which}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const overlap = faceGap < -0.05;
      hits.push(
        hit({
          ruleId: "dwv.stud-clearance",
          category: "dwv",
          profiles: profiles(project),
          section: "Layout",
          title: "Pipe clearance to the stud",
          status: overlap ? "fail" : "deviation",
          subjectId: run.spec.id,
          explanation: overlap
            ? `${run.spec.name} overlaps stud ${which} @ ${center}". The outside of the pipe crosses the stud face.`
            : `${run.spec.name} is ${faceGap.toFixed(2)}" from stud ${which} @ ${center}", under the ${minimum.toFixed(2)}" clearance from the pipe outside to the stud face.`,
          inputs: { gapIn: Number(faceGap.toFixed(2)), minimumIn: minimum, stud: which },
          unverified: false,
        }),
      );
    }
  }
  return hits;
}

function framingRules(project: Project): RuleHit[] {
  const hits: RuleHit[] = [];
  for (const run of project.runs) {
    if (run.existing) continue;
    const anchors: ReturnType<typeof v>[] = [];
    for (const fixture of project.fixtures) {
      if (fixture.drainRunId === run.id && run.points[0]) anchors.push(run.points[0]);
      if (fixture.ventRunId === run.id) anchors.push(fixture.ventTie);
    }
    const issues = framingIssues(project, run.points, run.size, anchors, run.id === "main-drain");
    if (!issues.length) continue;
    hits.push(
      hit({
        ruleId: "dwv.framing",
        category: "dwv",
        profiles: profiles(project),
        section: "Layout",
        title: "Pipe stays in the framing",
        status: "fail",
        subjectId: run.id,
        explanation: `${run.name}: ${issues.map((issue) => issue.message).join(" ")}`,
        inputs: { issues: issues.map((issue) => issue.kind).join(",") },
        unverified: false,
      }),
    );
  }
  return hits;
}

function onMeasuredStack(project: Project, point: { x: number; y: number; z: number }): boolean {
  const air = project.runs.find((run) => run.id === "air-stack");
  if (!air) return false;
  const limit = PIPE_OD[air.size] / 2 + 0.75;
  for (let i = 1; i < air.points.length; i++) {
    const a = air.points[i - 1];
    const b = air.points[i];
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const abz = b.z - a.z;
    const len2 = abx * abx + aby * aby + abz * abz;
    const t = len2 < 1e-8 ? 0 : Math.max(0, Math.min(1, ((point.x - a.x) * abx + (point.y - a.y) * aby + (point.z - a.z) * abz) / len2));
    const gap = Math.hypot(point.x - (a.x + abx * t), point.y - (a.y + aby * t), point.z - (a.z + abz * t));
    if (gap <= limit) return true;
  }
  return false;
}

function ventCavityRules(project: Project, analysis: Pick<Analysis, "built">): RuleHit[] {
  const hits: RuleHit[] = [];
  const face = project.wall.faceIn;
  const thick = wallThickness(project.wall);
  const floor = project.floor.topIn;
  for (const run of analysis.built) {
    if (run.spec.service !== "vent" || run.spec.id === "air-stack") continue;
    const rims = project.fixtures.filter((item) => item.ventRunId === run.spec.id).map((item) => item.floodRimIn);
    const rim = (rims.length ? Math.max(...rims) : (run.spec.search?.floodRimIn ?? 0)) + 6;
    const radius = PIPE_OD[run.spec.size] / 2;
    let bad: string | null = null;
    for (let i = 1; i < run.spec.points.length; i++) {
      const a = run.spec.points[i - 1];
      const b = run.spec.points[i];
      const plan = Math.hypot(b.x - a.x, b.z - a.z);
      const rise = Math.abs(b.y - a.y);
      const vertical = plan < 0.45;
      const steep = rise > 0.4 && rise + 0.15 >= plan;
      if (!vertical && !steep && Math.min(a.y, b.y) < rim - 0.15) {
        bad = "This dry vent turns horizontal before it is 6 inches above the flood rim. Below that height it has to rise at 45° or steeper until it is in the wall.";
      }
      for (const point of [a, b]) {
        if (onMeasuredStack(project, point)) continue;
        if (point.y > floor + 0.6 && (point.z < face + radius - 0.35 || point.z > face + thick - radius + 0.45)) {
          bad = "This vent runs outside the stud cavity above the floor. Vent piping stays in the wall.";
        }
      }
      const midY = (a.y + b.y) / 2;
      if (!vertical && !steep && midY < floor - 0.2 && midY > floor - 12) {
        bad = "This dry vent runs horizontally in the joists. It has to rise in the wall before it can turn.";
      }
    }
    if (!bad) continue;
    hits.push(
      hit({
        ruleId: "dwv.vent-cavity",
        category: "dwv",
        profiles: profiles(project),
        section: "UPC 905.2 / 905.3",
        title: "Vent stays in the wall",
        status: "fail",
        subjectId: run.spec.id,
        explanation: bad,
        inputs: { floodRimPlus6: rim },
        unverified: false,
      }),
    );
  }
  return hits;
}

function ventRules(project: Project, analysis: Pick<Analysis, "built">): RuleHit[] {
  const hits: RuleHit[] = [];
  for (const run of analysis.built) {
    if (run.spec.service !== "vent") continue;
    let back = false;
    let lowHorizontal = false;
    const sharing = project.fixtures.filter((item) => item.ventRunId === run.spec.id);
    const fixture = sharing[0];
    const rim = (sharing.length ? Math.max(...sharing.map((item) => item.floodRimIn)) : 0) + 6;
    for (let i = 1; i < run.spec.points.length; i++) {
      const a = run.spec.points[i - 1];
      const b = run.spec.points[i];
      if (b.y + 0.08 < a.y) back = true;
      const plan = Math.hypot(b.x - a.x, b.z - a.z);
      const rise = Math.abs(b.y - a.y);
      if (plan > rise && a.y < rim - 0.1 && b.y < rim - 0.1) lowHorizontal = true;
    }
    hits.push(
      hit({
        ruleId: "dwv.vent-grade",
        category: "dwv",
        profiles: profiles(project),
        section: project.profile === "upc-wa" ? "UPC 905.1" : "IPC 905.2",
        title: "Vent graded back to the drain",
        status: back ? "fail" : "pass",
        subjectId: run.spec.id,
        explanation: back
          ? "Walking away from the drain connection, this vent loses elevation. Water would sit in the low spot instead of draining back."
          : "Walking away from the drain connection, the vent stays level or rises, so it can drip back to the drain.",
        inputs: { backgrade: back },
        unverified: project.profile === "irc",
      }),
    );
    if (lowHorizontal) {
      const usesVentEll = run.fittings.some((fitting) => fitting.catalogId === "vent-ell");
      hits.push(
        hit({
          ruleId: "dwv.vent-rise",
          category: "dwv",
          profiles: profiles(project),
          section: "UPC 905.3",
          title: "Vent rise before a horizontal offset",
          status: usesVentEll ? "fail" : "warn",
          subjectId: run.spec.id,
          explanation: usesVentEll
            ? "This offset is still below 6 inches over the flood rim and it uses a short vent ell. Below that height the offset needs drainage fittings and grade."
            : "This offset runs before the vent is 6 inches above the flood rim. That is allowed only when the structure will not let it rise, and the offset then needs drainage fittings and grade back to the drain.",
          inputs: { floodRimPlus6: rim },
          unverified: project.profile === "irc",
        }),
      );
    }
    const drain = project.runs.find((item) => item.id === fixture?.drainRunId);
    if (drain) {
      const minVent = Math.max(1.25, drain.size / 2) as Nominal;
      const rounded: Nominal = minVent <= 1.25 ? 1.25 : minVent <= 1.5 ? 1.5 : minVent <= 2 ? 2 : minVent <= 3 ? 3 : 4;
      const ok = run.spec.size + 1e-6 >= rounded;
      const load = fixture ? dfuFor(fixture.kind, fixture.occupancy).dfu : 0;
      const cap = UPC_703_2.ventDfu[run.spec.size];
      hits.push(
        hit({
          ruleId: "dwv.vent-size",
          category: "dwv",
          profiles: profiles(project),
          section: "UPC Table 703.2 note 6",
          title: "Vent size",
          status: !ok || load > cap ? "fail" : "pass",
          subjectId: run.spec.id,
          explanation: !ok
            ? `This vent is ${run.spec.size}". An individual vent is at least 1-1/4" and at least half the drain it serves (${drain.size}" drain, so ${rounded}" minimum).`
            : `Vent is ${run.spec.size}" for a ${drain.size}" drain and ${load} DFU. The vent table allows ${cap} DFU at this size.`,
          inputs: { vent: run.spec.size, drain: drain.size, minimum: rounded, dfu: load, cap },
          unverified: false,
        }),
      );
    }
  }
  return hits;
}

function structuralRules(project: Project, analysis: Pick<Analysis, "holes">): RuleHit[] {
  return analysis.holes
    .filter((hole) => hole.memberKind !== "subfloor")
    .map((hole) => {
      const section =
        hole.memberKind === "joist"
          ? project.floor.joistKind === "i-joist"
            ? "IRC R502.8.2"
            : "IRC R502.8.1"
          : hole.memberKind === "plate"
            ? "IRC R602.6.1"
            : "IRC R602.6";
      const status: RuleStatus = hole.status === "deviation" && project.constraints?.strictUpc ? "fail" : hole.status;
      return hit({
        ruleId: `structural.${hole.memberKind}-bore`,
        category: "structural",
        profiles: ["upc-wa", "irc"],
        section,
        title: `${hole.memberLabel} bore`,
        status,
        subjectId: hole.id,
        explanation: `${hole.notes.join(" ")} This is framing guidance from the residential code, not a plumbing section and not an engineered design.`,
        inputs: {
          diameterIn: Number(hole.diameterIn.toFixed(3)),
          offsetFromMidDepthIn: Number(hole.offsetFromMidDepthIn.toFixed(3)),
          edgeTopIn: Number(hole.edgeTopIn.toFixed(3)),
          edgeBottomIn: Number(hole.edgeBottomIn.toFixed(3)),
          edgeNearIn: Number(hole.edgeNearIn.toFixed(3)),
          edgeFarIn: Number(hole.edgeFarIn.toFixed(3)),
        },
        unverified: false,
      });
    });
}

import { describe, expect, it } from "vitest";
import { analyze } from "../src/analyze";
import { misalignment } from "../src/framing";
import { holeDiameter, socketDepth } from "../src/data/fittings";
import { assessHole, dirClass, fittingVerdictShape, scoreValue } from "../src/route";
import { dfuFor, evaluateRules, UPC_703_2, UPC_TRAP_ARM } from "../src/rules";
import { createSampleProject, SAMPLE_FALL_IN, SAMPLE_PLAN_IN } from "../src/sample";
import { v } from "../src/geom";
import type { Member, Project, RunSpec } from "../src/types";

describe("catalog geometry", () => {
  it("derives socket depth from the Charlotte coupling", () => {
    expect(socketDepth(3, "PVC")).toBeCloseTo(1.5, 5);
    expect(socketDepth(4, "PVC")).toBeCloseTo(1.75, 5);
    expect(socketDepth(2, "PVC")).toBeCloseTo((1.75 - 15 / 64) / 2, 5);
    expect(socketDepth(1.5, "PVC")).toBeCloseTo((1 + 9 / 16 - 1 / 8) / 2, 5);
  });

  it("sizes a bore as outside diameter plus the layout clearance", () => {
    expect(holeDiameter(2, 0.125)).toBeCloseTo(2.5, 5);
    expect(holeDiameter(3, 0.125)).toBeCloseTo(3.625, 5);
  });
});

describe("framing grids do not have to line up", () => {
  it("puts the sample stack 4 inches off the joist bay center", () => {
    const project = createSampleProject();
    const align = misalignment(project);
    expect(align.studBayCenterIn).toBe(120);
    expect(align.joistBayCenterIn).toBe(124);
    expect(align.offsetIn).toBeCloseTo(4, 5);
  });
});

describe("joist and stud bore checks", () => {
  const joist: Member = {
    id: "j",
    kind: "joist",
    label: "2x10",
    box: { min: v(0, -10, 0), max: v(1.5, -0.75, 80) },
    engineered: false,
    bearing: false,
    depthIn: 9.25,
    thicknessIn: 1.5,
  };
  const project = createSampleProject();

  it("accepts a 2 inch pipe centered in a 2x10 and rejects a 3 inch pipe", () => {
    const ok = assessHole(project, joist, v(0.75, -5.375, 20), 2.5);
    expect(ok.status).toBe("pass");
    expect(ok.edgeTopIn).toBeGreaterThan(2);
    const tooBig = assessHole(project, joist, v(0.75, -5.375, 20), 3.625);
    expect(tooBig.status).toBe("fail");
  });

  it("marks a hole inside 2 inches of the joist edge as a deviation while it stays within one-third", () => {
    const high = assessHole(project, joist, v(0.75, -2.2, 20), 2.5);
    expect(high.status).toBe("deviation");
    expect(high.edgeTopIn).toBeLessThan(2);
    expect(high.notes[0]).toMatch(/IRC R502\.8\.1/);
  });

  it("flags a 2 inch bore in a 2x4 and allows 1-1/2 inch in a nonbearing stud", () => {
    const stud: Member = {
      id: "s",
      kind: "stud",
      label: "stud",
      box: { min: v(15.25, 1.5, 0), max: v(16.75, 90, 3.5) },
      engineered: false,
      bearing: false,
      depthIn: 3.5,
      thicknessIn: 1.5,
    };
    const small = assessHole(project, stud, v(16, 40, 1.75), 2.025);
    expect(small.status).toBe("pass");
    const big = assessHole(project, stud, v(16, 40, 1.75), 2.5);
    expect(big.status).toBe("deviation");
    expect(big.notes[0]).toMatch(/nail plate/i);
    const tooWide = assessHole(project, stud, v(16, 40, 1.75), 4);
    expect(tooWide.status).toBe("fail");
    const bearing = { ...stud, bearing: true };
    const doubled = assessHole(project, bearing, v(16, 40, 1.75), 2.025);
    expect(doubled.status).toBe("warn");
  });
});

describe("direction and score", () => {
  it("classifies a flat 45 as horizontal and a drop as vertical", () => {
    expect(dirClass(v(1, 0, 0), v(0, -1, 0))).toBe("H-V");
    expect(dirClass(v(1, 0, 0), v(1, 0, 1))).toBe("H-H");
    expect(dirClass(v(0, -1, 0), v(1, 0, 0))).toBe("V-H");
  });

  it("rejects a sanitary tee on a horizontal-to-horizontal turn", () => {
    expect(
      fittingVerdictShape({
        id: "x",
        catalogId: "san-tee",
        runId: "r",
        sizeLabel: "2",
        at: v(0, 0, 0),
        dirClass: "H-H",
        angleDeg: 90,
        role: "branch",
        note: "",
      }),
    ).toBe("fail");
  });

  it("lets one extra hole outweigh any reasonable pile of fittings", () => {
    const withHole = scoreValue(3, 2, 100);
    const noHole = scoreValue(2, 12, 400);
    expect(withHole).toBeGreaterThan(noHole);
    expect(scoreValue(2, 4, 100)).toBeGreaterThan(scoreValue(2, 3, 500));
  });
});

describe("UPC tables used by the rules", () => {
  it("matches the published fixture-unit and trap-arm figures we checked", () => {
    expect(dfuFor("lavatory", "private").dfu).toBe(1);
    expect(dfuFor("water-closet", "private").dfu).toBe(3);
    expect(dfuFor("clothes-washer", "private").dfu).toBe(3);
    expect(UPC_703_2.horizontalDfu[2]).toBe(8);
    expect(UPC_703_2.verticalDfu[3]).toBe(48);
    expect(UPC_703_2.horizontalDfu[1.5]).toBe(1);
    expect(UPC_TRAP_ARM.maxIn[1.5]).toBe(42);
    expect(UPC_TRAP_ARM.maxIn[2]).toBe(60);
    expect(UPC_TRAP_ARM.waterClosetMaxIn).toBe(72);
  });

  it("grades a 3 inch drain laid at 1/8 inch per foot as a deviation under the UPC profile", () => {
    const project = createSampleProject();
    project.runs = [
      {
        id: "flat",
        name: "Flat 3 inch",
        service: "drain",
        size: 3,
        points: [v(0, 0, 0), v(96, -1, 0)],
      },
    ];
    project.fixtures = [];
    const analysis = analyze(project);
    const slope = analysis.rules.find((rule) => rule.ruleId === "dwv.slope" && rule.subjectId === "flat");
    expect(slope?.status).toBe("deviation");
    expect(slope?.section).toBe("UPC 708.1");
    expect(slope?.explainRequest.kind).toBe("dwv-rule");
  });

  it("grades 0.24 in/ft up to 1/4 in/ft as a deviation and a flatter segment as a failure", () => {
    const grade = (points: RunSpec["points"], size: RunSpec["size"] = 2) => {
      const project = createSampleProject();
      project.profile = "upc-wa";
      project.runs = [{ id: "piece", name: "Piece", service: "drain", size, points }];
      project.fixtures = [];
      const analysis = analyze(project);
      return {
        rule: analysis.rules.find((rule) => rule.ruleId === "dwv.slope" && rule.subjectId === "piece"),
        budget: analysis.budgets.find((item) => item.runId === "piece"),
      };
    };

    const atBand = grade([v(0, 0, 0), v(120, -2.45, 0)]);
    expect(atBand.rule?.status).toBe("deviation");
    expect(atBand.rule?.explanation).toMatch(/0\.24 in\/ft/);
    expect(atBand.rule?.explanation).toMatch(/worst segment/);
    expect(atBand.budget?.worstSegment?.slopeInPerFt).toBeCloseTo(0.245, 3);
    expect(atBand.budget?.worstSegment?.planIn).toBeCloseTo(120, 1);

    expect(grade([v(0, 0, 0), v(120, -2.4, 0)]).rule?.status).toBe("deviation");
    expect(grade([v(0, 0, 0), v(120, -2.5, 0)]).rule?.status).toBe("pass");
    expect(grade([v(0, 0, 0), v(120, -2.39, 0)]).rule?.status).toBe("fail");
    expect(grade([v(0, 0, 0), v(120, -1.9, 0)]).rule?.status).toBe("fail");

    const hidden = grade([v(0, 0, 0), v(96, -2, 0), v(120, -2, 0)]);
    expect(hidden.rule?.status).toBe("fail");
    expect(hidden.budget?.worstSegment?.planIn).toBeCloseTo(24, 1);
    expect(hidden.budget?.worstSegment?.slopeInPerFt).toBeCloseTo(0, 2);
    expect(hidden.rule?.explanation).toMatch(/starting at \(96\.0, -2\.0, 0\.0\)/);

    const trap = grade([v(0, 0, 0), v(0, -6, 0), v(8, -6, 0), v(8, -4, 0), v(80, -5.5, 0)]);
    expect(trap.budget?.worstSegment?.planIn).toBeCloseTo(72, 1);
    expect(trap.budget?.worstSegment?.slopeInPerFt).toBeCloseTo(0.25, 2);
    expect(trap.rule?.status).toBe("pass");
    expect(trap.rule?.explanation).toMatch(/worst segment/);
  });
});

function pipes(runs: RunSpec[]): Project {
  const project = createSampleProject();
  project.runs = runs;
  project.fixtures = [];
  return project;
}

function run(id: string, points: RunSpec["points"]): RunSpec {
  return { id, name: id, service: "drain", size: 2, points };
}

describe("pipe clashes", () => {
  it("fails two pipes that pass through each other, including a vertex dropped on the crossing", () => {
    const straight = pipes([
      run("arm", [v(0, 10, 1.75), v(40, 10, 1.75)]),
      run("drop", [v(20, 0, 1.75), v(20, 40, 1.75)]),
    ]);
    const hit = analyze(straight).crossings.find((crossing) => crossing.status === "fail");
    expect(hit).toBeTruthy();
    expect(hit!.centerGapIn).toBeLessThan(0.05);
    expect(hit!.point.x).toBeCloseTo(20, 1);
    expect(hit!.point.y).toBeCloseTo(10, 1);

    const spliced = pipes([
      run("arm", [v(0, 10, 1.75), v(20, 10, 1.75), v(40, 10, 1.75)]),
      run("drop", [v(20, 0, 1.75), v(20, 10, 1.75), v(20, 40, 1.75)]),
    ]);
    const through = analyze(spliced).crossings.filter((crossing) => crossing.status === "fail");
    expect(through.length).toBeGreaterThan(0);
    expect(through.some((crossing) => crossing.centerGapIn < 0.05)).toBe(true);
  });

  it("does not call a branch that ends on its host a clash", () => {
    const joined = pipes([
      run("host", [v(0, 10, 1.75), v(40, 10, 1.75)]),
      run("branch", [v(20, 10, 1.75), v(20, 30, 1.75)]),
    ]);
    expect(analyze(joined).crossings.filter((crossing) => crossing.status === "fail")).toEqual([]);

    const barrel = 2.375 / 2;
    const onBarrel = pipes([
      run("host", [v(0, 10, 1.75), v(40, 10, 1.75)]),
      run("branch", [v(20, 10 + barrel, 1.75), v(20, 30, 1.75)]),
    ]);
    expect(analyze(onBarrel).crossings.filter((crossing) => crossing.status === "fail")).toEqual([]);
  });

  it("fails a trap arm that keeps going and crosses its own drop", () => {
    const loop = pipes([
      run("lav", [
        v(10, 18, 1.75),
        v(40, 18, 1.75),
        v(40, 6, 1.75),
        v(20, 6, 1.75),
        v(20, 24, 1.75),
      ]),
    ]);
    const hits = analyze(loop).crossings.filter((crossing) => crossing.status === "fail");
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((crossing) => crossing.aRunId === "lav" && crossing.bRunId === "lav")).toBe(true);
  });
});

describe("sample project", () => {
  const analysis = analyze(createSampleProject());

  it("drops the washer 2.45 inches over 117.6 inches, and the elbow hub leaves the bore window 0.20 inch short", () => {
    expect(SAMPLE_PLAN_IN).toBeCloseTo(117.6, 5);
    expect(SAMPLE_FALL_IN).toBeCloseTo(2.45, 5);
    const budget = analysis.budgets.find((item) => item.runId === "washer-drain");
    expect(budget).toBeTruthy();
    expect(budget!.actualFallIn).toBeCloseTo(2.45, 2);
    expect(budget!.requiredFallIn).toBeCloseTo(2.45, 2);
    expect(budget!.marginIn).toBeCloseTo(-0.2, 2);
    expect(budget!.status).toBe("fail");
    const first = analysis.holes.find((hole) => hole.runId === "washer-drain" && hole.memberKind === "joist");
    expect(first?.diameterIn).toBeCloseTo(3, 2);
  });

  it("shows the washer vent crossing the drain with a tight outside clearance", () => {
    const cross = analysis.crossings.find(
      (item) =>
        (item.aRunId === "washer-drain" && item.bRunId === "washer-vent") ||
        (item.bRunId === "washer-drain" && item.aRunId === "washer-vent"),
    );
    expect(cross).toBeTruthy();
    expect(cross!.surfaceClearanceIn).toBeGreaterThan(0);
    expect(cross!.surfaceClearanceIn).toBeLessThan(0.5);
    expect(cross!.upperRunId).toBe("washer-vent");
    expect(cross!.status).toBe("warn");
    const overlaps = analysis.crossings.filter((item) => item.surfaceClearanceIn < 0);
    expect(overlaps).toEqual([]);
    const lavHoles = analysis.holes.filter((hole) => hole.runId.startsWith("lav") && hole.memberKind === "stud");
    expect(lavHoles.length).toBeGreaterThan(0);
    expect(lavHoles.every((hole) => hole.status === "pass")).toBe(true);
  });

  it("bores joists for the washer and flags the 3 inch stack in a 2x4 plate", () => {
    const joistHoles = analysis.holes.filter((hole) => hole.runId === "washer-drain" && hole.memberKind === "joist");
    expect(joistHoles.length).toBeGreaterThan(4);
    const plate = analysis.holes.find((hole) => hole.runId === "stack" && hole.memberId === "plate-bottom");
    expect(plate?.status).toBe("fail");
  });

  it("keeps the washer vent from sloping the wrong way", () => {
    const grade = analysis.rules.find((rule) => rule.ruleId === "dwv.vent-grade");
    expect(grade?.status).toBe("pass");
    const rise = analysis.rules.find((rule) => rule.ruleId === "dwv.vent-rise");
    expect(rise?.status).toBe("warn");
  });

  it("ranks a candidate and prices the fittings it could identify", () => {
    const washer = analysis.comparisons.find((item) => item.runId === "washer-drain");
    expect(washer).toBeTruthy();
    expect(washer!.options.some((option) => option.manual)).toBe(true);
    expect(washer!.options.some((option) => option.recommended)).toBe(true);
    const manual = washer!.options.find((option) => option.manual)!;
    const recommended = washer!.options.find((option) => option.recommended)!;
    expect(recommended.score.hardFails).toBeLessThanOrEqual(manual.score.hardFails);
    expect(analysis.parts.lines.length).toBeGreaterThan(3);
    expect(analysis.parts.referenceSubtotal).toBeGreaterThan(0);
    expect(analysis.parts.note.toLowerCase()).toContain("abs");
  });

  it("does not put a sanitary tee on a flat turn in the sample", () => {
    const bad = analysis.rules.filter(
      (rule) => rule.ruleId === "dwv.fitting-direction" && rule.status === "fail",
    );
    expect(bad).toEqual([]);
  });
});

describe("a vent that falls away from its drain", () => {
  it("fails the grade check", () => {
    const project: Project = createSampleProject();
    project.runs = [
      {
        id: "bad-vent",
        name: "Backgraded vent",
        service: "vent",
        size: 1.5,
        points: [v(0, 10, 0), v(40, 8, 0)],
      },
    ];
    project.fixtures = [];
    const rules = evaluateRules(project, analyze(project));
    const grade = rules.find((rule) => rule.ruleId === "dwv.vent-grade");
    expect(grade?.status).toBe("fail");
  });
});

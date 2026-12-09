import { defaultJob, type FixtureInput, type JobInput } from "./job";
import type { FixtureKind, Project } from "./types";

const KEY = "dwv-framing-planner.project";

export interface PlannerSave {
  version: 2 | 3;
  mode: "job" | "sample" | "imported";
  autosaveSeconds: number | null;
  job: JobInput;
  project: Project;
}

export function saveLocal(save: PlannerSave): void {
  localStorage.setItem(KEY, JSON.stringify(save));
}

export function loadLocal(): PlannerSave | null {
  const raw = localStorage.getItem(KEY);
  if (!raw) return null;
  try {
    return coerceSave(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function exportJson(save: PlannerSave): string {
  return JSON.stringify(save, null, 2);
}

export function importJson(raw: string): PlannerSave {
  return coerceSave(JSON.parse(raw));
}

export function coerceSave(parsed: unknown): PlannerSave {
  if (isProject(parsed)) {
    return {
      version: 3,
      mode: "imported",
      autosaveSeconds: 30,
      job: defaultJob(),
      project: parsed,
    };
  }
  if (isSave(parsed)) {
    parsed.job = normalizeJob(parsed.job);
    parsed.version = 3;
    return parsed;
  }
  throw new Error("That file is not a DWV planner project.");
}

export function normalizeJob(value: object): JobInput {
  const base = defaultJob();
  const legacy = value as Partial<JobInput> & {
    fixtureKind?: FixtureKind;
    fixtureX?: string;
    fixtureY?: string;
    fixtureZ?: string;
  };
  const fixtures: FixtureInput[] = Array.isArray(legacy.fixtures)
    ? legacy.fixtures.map((fixture, index) => ({
        id: fixture.id || `fixture-${index + 1}`,
        kind: fixture.kind ?? "lavatory",
        x: fixture.x ?? "4",
        y: fixture.y ?? "2",
        z: fixture.z ?? "2'7\"",
        open: fixture.open !== false,
        outlet: fixture.outlet,
        joistPenetrations: fixture.joistPenetrations ?? "default",
        shareRiser: fixture.shareRiser ?? "auto",
      }))
    : [
        {
          id: "fixture-1",
          kind: legacy.fixtureKind ?? "lavatory",
          x: legacy.fixtureX ?? "4",
          y: legacy.fixtureY ?? "2",
          z: legacy.fixtureZ ?? "2'7\"",
          open: true,
        },
      ];
  return {
    ...base,
    ...(legacy as JobInput),
    studOffset: legacy.studOffset ?? "0",
    joistOffset: legacy.joistOffset ?? "0",
    fixtures: fixtures.length ? fixtures : base.fixtures,
    holes: Array.isArray(legacy.holes) ? legacy.holes : [],
    frozenRuns: Array.isArray(legacy.frozenRuns) ? legacy.frozenRuns : [],
    cleanoutByRun: legacy.cleanoutByRun ?? {},
    constraints: {
      allowJoistPenetrations: legacy.constraints?.allowJoistPenetrations ?? false,
      allowStudPenetrations: legacy.constraints?.allowStudPenetrations ?? true,
      allowSixteenthBends: legacy.constraints?.allowSixteenthBends ?? false,
      allowBumpOut: legacy.constraints?.allowBumpOut ?? false,
      strictUpc: legacy.constraints?.strictUpc === true,
      minHoleClearanceAbovePlateIn: Math.max(1, legacy.constraints?.minHoleClearanceAbovePlateIn ?? 2),
      minPipeToStudClearanceIn: Math.max(0, legacy.constraints?.minPipeToStudClearanceIn ?? 1),
      floorOutletEdgeIn: Math.max(0.5, legacy.constraints?.floorOutletEdgeIn ?? 2),
    },
    sections: legacy.sections ?? {},
  };
}

function isProject(value: unknown): value is Project {
  if (!value || typeof value !== "object") return false;
  const project = value as Partial<Project>;
  return Boolean(project.floor && project.wall && Array.isArray(project.runs));
}

function isSave(value: unknown): value is PlannerSave {
  if (!value || typeof value !== "object") return false;
  const save = value as Partial<PlannerSave>;
  return (save.version === 2 || save.version === 3) && isProject(save.project) && Boolean(save.job);
}

/**
 * Optional server. The app never requires it.
 * Set VITE_SAVE_API to the stub's origin, for example http://127.0.0.1:8787.
 */
export async function saveRemote(project: Project): Promise<{ ok: boolean; id?: string; reason?: string }> {
  const base = import.meta.env.VITE_SAVE_API as string | undefined;
  if (!base) return { ok: false, reason: "No save server configured." };
  try {
    const response = await fetch(`${base.replace(/\/$/, "")}/api/projects`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(project),
    });
    if (!response.ok) return { ok: false, reason: `Server answered ${response.status}.` };
    const body = (await response.json()) as { id?: string };
    return { ok: true, id: body.id };
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : "Network error." };
  }
}

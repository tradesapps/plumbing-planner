import { buildJobProject, defaultJob, type FixtureInput, type JobInput } from "./job";
import type { FixtureKind, Project } from "./types";

/** Single slot used by Save locally, Load, and autosave. */
export const LOCAL_SAVE_KEY = "dwv-framing-planner.project";

/**
 * Named examples are localStorage keys, not folders.
 * A key may contain "/". Nothing in this app rejects one.
 * Each example is stored at `examples/<name>.json`.
 */
export const EXAMPLES_PREFIX = "examples/";

const EXAMPLE_KEY = /^examples\/[a-z0-9][a-z0-9-]{0,63}\.json$/;

const KEY = LOCAL_SAVE_KEY;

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

/** Enough of the Storage API for the planner's own keys. Tests pass a fake. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key(index: number): string | null;
  readonly length: number;
}

function activeStore(store?: KeyValueStore): KeyValueStore {
  if (store) return store;
  if (typeof localStorage === "undefined") throw new Error("Saving examples needs a browser.");
  return localStorage;
}

export function isExampleStorageKey(key: string): boolean {
  return EXAMPLE_KEY.test(key);
}

/**
 * Turn a typed name into `examples/<name>.json`.
 * `hall bath`, `hall-bath`, and `examples/hall-bath.json` all map to the same key.
 * A slash after the examples prefix is rejected so the name stays one file.
 */
export function exampleStorageKey(name: string): string {
  let body = name.trim();
  if (body.toLowerCase().startsWith(EXAMPLES_PREFIX)) body = body.slice(EXAMPLES_PREFIX.length);
  if (body.toLowerCase().endsWith(".json")) body = body.slice(0, -".json".length);
  if (body.includes("/") || body.includes("\\")) {
    throw new Error("Use a single name. Examples are stored as examples/<name>.json.");
  }
  const slug = body
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64)
    .replace(/-+$/g, "");
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(slug)) {
    throw new Error("Name the example with letters or numbers. It is stored as examples/<name>.json.");
  }
  return `${EXAMPLES_PREFIX}${slug}.json`;
}

export function saveExample(name: string, save: PlannerSave, store?: KeyValueStore): string {
  const key = exampleStorageKey(name);
  activeStore(store).setItem(key, JSON.stringify(save));
  return key;
}

/** The saved copy, or null when this key is empty. Throws when the stored JSON cannot be read. */
export function loadSavedExample(key: string, store?: KeyValueStore): PlannerSave | null {
  if (!isExampleStorageKey(key)) return null;
  const raw = activeStore(store).getItem(key);
  if (raw === null) return null;
  return readExampleDocument(JSON.parse(raw));
}

export function listExampleKeys(store?: KeyValueStore): string[] {
  const box = activeStore(store);
  const keys: string[] = [];
  for (let index = 0; index < box.length; index += 1) {
    const key = box.key(index);
    if (key && isExampleStorageKey(key)) keys.push(key);
  }
  return keys.sort();
}

export function deleteExample(key: string, store?: KeyValueStore): void {
  if (!isExampleStorageKey(key)) throw new Error("That example is not under examples/.");
  activeStore(store).removeItem(key);
}

/**
 * Read an example file or a saved copy.
 * A bare job is the format to add under `examples/`. A planner export also loads.
 */
export function readExampleDocument(parsed: unknown): PlannerSave {
  const wrapped = wrappedJob(parsed);
  if (wrapped) return saveFromJob(wrapped);
  if (isBareJob(parsed)) return saveFromJob(parsed);
  return coerceSave(parsed);
}

function wrappedJob(value: unknown): object | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if ("version" in record || "project" in record) return null;
  const job = record.job;
  if (!job || typeof job !== "object" || Array.isArray(job)) return null;
  return job;
}

function isBareJob(value: unknown): value is object {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  if ("version" in record || "project" in record || "runs" in record || "floor" in record) return false;
  return typeof record.name === "string" || typeof record.wallLength === "string" || Array.isArray(record.fixtures);
}

function saveFromJob(value: object): PlannerSave {
  const job = normalizeJob(value);
  const built = buildJobProject(job);
  if (!built.ok) throw new Error(built.errors.map((error) => error.message).join(" "));
  return { version: 3, mode: "job", autosaveSeconds: job.autosaveSeconds, job, project: built.project };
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

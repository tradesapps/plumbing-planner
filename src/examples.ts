import {
  isExampleStorageKey,
  listExampleKeys,
  loadSavedExample,
  readExampleDocument,
  type KeyValueStore,
  type PlannerSave,
} from "./storage";

/**
 * Job files in `examples/*.json`. Vite bundles every match, so a new file
 * shows up in the Examples list without a code change. See examples/README.md.
 */
const bundledModules = import.meta.glob("../examples/*.json", {
  eager: true,
  import: "default",
}) as Record<string, unknown>;

export interface ExampleChoice {
  /** Always `examples/<name>.json`, whether it is a file or a localStorage key. */
  id: string;
  source: "saved" | "file";
}

export function bundledExampleIds(): string[] {
  return Object.keys(bundledModules)
    .map((path) => `examples/${path.split("/").pop() ?? ""}`)
    .filter((id) => isExampleStorageKey(id))
    .sort();
}

export function loadBundledExample(id: string): PlannerSave | null {
  if (!isExampleStorageKey(id)) return null;
  const file = id.slice("examples/".length);
  const entry = Object.entries(bundledModules).find(([path]) => path.endsWith(`/${file}`));
  if (!entry) return null;
  return readExampleDocument(entry[1]);
}

/** Files and saved copies, one row per id. A saved copy wins when both exist. */
export function listExampleChoices(store?: KeyValueStore): ExampleChoice[] {
  const saved = new Set(listExampleKeys(store));
  const ids = new Set<string>([...bundledExampleIds(), ...saved]);
  return [...ids].sort().map((id) => ({ id, source: saved.has(id) ? "saved" : "file" }));
}

/** Saved copy first, then the file in `examples/`. */
export function openExample(id: string, store?: KeyValueStore): { save: PlannerSave; source: "saved" | "file" } {
  if (!isExampleStorageKey(id)) throw new Error("Choose an example under examples/.");
  const saved = loadSavedExample(id, store);
  if (saved) return { save: saved, source: "saved" };
  const file = loadBundledExample(id);
  if (file) return { save: file, source: "file" };
  throw new Error(`Could not read ${id}.`);
}

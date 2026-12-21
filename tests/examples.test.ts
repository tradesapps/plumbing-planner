import { describe, expect, it } from "vitest";
import { bundledExampleIds, listExampleChoices, openExample } from "../src/examples";
import { buildJobProject, defaultJob } from "../src/job";
import {
  LOCAL_SAVE_KEY,
  deleteExample,
  exampleStorageKey,
  isExampleStorageKey,
  listExampleKeys,
  loadLocal,
  readExampleDocument,
  saveExample,
  saveLocal,
  type KeyValueStore,
  type PlannerSave,
} from "../src/storage";

function memoryStore(): KeyValueStore {
  const keys: string[] = [];
  const values = new Map<string, string>();
  return {
    get length() {
      return keys.length;
    },
    key(index: number) {
      return keys[index] ?? null;
    },
    getItem(key: string) {
      return values.has(key) ? (values.get(key) ?? null) : null;
    },
    setItem(key: string, value: string) {
      if (!values.has(key)) keys.push(key);
      values.set(key, String(value));
    },
    removeItem(key: string) {
      if (!values.has(key)) return;
      values.delete(key);
      const index = keys.indexOf(key);
      if (index >= 0) keys.splice(index, 1);
    },
  };
}

function plannerSave(name: string): PlannerSave {
  const job = defaultJob();
  job.name = name;
  const built = buildJobProject(job);
  if (!built.ok) throw new Error(built.errors.map((error) => error.message).join(" "));
  return { version: 3, mode: "job", autosaveSeconds: job.autosaveSeconds, job, project: built.project };
}

describe("example storage keys", () => {
  it("keeps a slash in examples/ keys", () => {
    const store = memoryStore();
    store.setItem("examples/abc.json", "{\"ok\":true}");
    expect(store.getItem("examples/abc.json")).toBe("{\"ok\":true}");
    expect(store.key(0)).toBe("examples/abc.json");
    expect(exampleStorageKey("abc")).toBe("examples/abc.json");
    expect(exampleStorageKey("examples/abc.json")).toBe("examples/abc.json");
    expect(exampleStorageKey("Examples/ABC.JSON")).toBe("examples/abc.json");
    expect(isExampleStorageKey("examples/abc.json")).toBe(true);
  });

  it("turns a typed name into one examples/ file", () => {
    expect(exampleStorageKey("Hall bath")).toBe("examples/hall-bath.json");
    expect(exampleStorageKey("hall-bath")).toBe("examples/hall-bath.json");
    expect(() => exampleStorageKey("nested/name")).toThrow(/single name/);
    expect(() => exampleStorageKey("examples/nested/name.json")).toThrow(/single name/);
    expect(() => exampleStorageKey("...")).toThrow(/letters or numbers/);
    expect(() => exampleStorageKey("")).toThrow(/letters or numbers/);
  });

  it("saves several examples without touching the single local slot", () => {
    const store = memoryStore();
    store.setItem(LOCAL_SAVE_KEY, JSON.stringify(plannerSave("Local")));
    store.setItem("dwv-annotations", "1");
    store.setItem("examples/not a key", "{}");

    expect(saveExample("Hall bath", plannerSave("Hall"), store)).toBe("examples/hall-bath.json");
    expect(saveExample("short wall", plannerSave("Short"), store)).toBe("examples/short-wall.json");

    expect(listExampleKeys(store)).toEqual(["examples/hall-bath.json", "examples/short-wall.json"]);
    expect(JSON.parse(store.getItem(LOCAL_SAVE_KEY) ?? "{}").job.name).toBe("Local");
    expect(store.getItem("dwv-annotations")).toBe("1");
    expect(openExample("examples/hall-bath.json", store).save.job.name).toBe("Hall");
    expect(openExample("examples/short-wall.json", store).source).toBe("saved");
  });

  it("keeps save and load on the single local key when the browser store is used", () => {
    const store = memoryStore();
    const previous = globalThis.localStorage;
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: store });
    try {
      saveLocal(plannerSave("Slot"));
      saveExample("other", plannerSave("Other"));
      expect(loadLocal()?.job.name).toBe("Slot");
      expect(store.getItem(LOCAL_SAVE_KEY)).toContain("Slot");
      expect(listExampleKeys()).toEqual(["examples/other.json"]);
      expect(listExampleKeys()).not.toContain(LOCAL_SAVE_KEY);
    } finally {
      Object.defineProperty(globalThis, "localStorage", { configurable: true, value: previous });
    }
  });
});

describe("example files", () => {
  it("lists the bundled fixtures as examples/ paths", () => {
    expect(bundledExampleIds()).toEqual(["examples/new-job.json", "examples/short-wall.json"]);
  });

  it("loads a job file and builds the wall from it", () => {
    const opened = openExample("examples/short-wall.json", memoryStore());
    expect(opened.source).toBe("file");
    expect(opened.save.job.name).toBe("Example short wall");
    expect(opened.save.job.wallLength).toBe("8");
    expect(opened.save.project.wall.lengthIn).toBeCloseTo(96, 5);
  });

  it("lets a saved copy override the file, then fall back when removed", () => {
    const store = memoryStore();
    saveExample("new-job", plannerSave("Saved override"), store);
    const saved = openExample("examples/new-job.json", store);
    expect(saved.source).toBe("saved");
    expect(saved.save.job.name).toBe("Saved override");
    expect(listExampleChoices(store).find((choice) => choice.id === "examples/new-job.json")?.source).toBe("saved");

    deleteExample("examples/new-job.json", store);
    const file = openExample("examples/new-job.json", store);
    expect(file.source).toBe("file");
    expect(file.save.job.name).toBe("Example new job");
    expect(listExampleChoices(store).map((choice) => choice.id)).toEqual(["examples/new-job.json", "examples/short-wall.json"]);
  });

  it("accepts a planner export and a wrapped job", () => {
    const exported = readExampleDocument(JSON.parse(JSON.stringify(plannerSave("Exported"))));
    expect(exported.version).toBe(3);
    expect(exported.job.name).toBe("Exported");
    const wrapped = readExampleDocument({ job: { name: "Wrapped", wallLength: "10" } });
    expect(wrapped.job.name).toBe("Wrapped");
    expect(wrapped.job.wallLength).toBe("10");
    expect(wrapped.project.wall.lengthIn).toBeCloseTo(120, 5);
  });
});

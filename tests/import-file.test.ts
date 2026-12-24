/**
 * @vitest-environment jsdom
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ensureImportInput, IMPORT_FILE_ACCEPT, importFailureMessage, readImportedProject } from "../src/import-file";
import { buildJobProject } from "../src/job";

const exportPath = "tests/fixtures/thomas-import-v3-job.json";

describe("project JSON import", () => {
  it("keeps a JSON file input in the document for Safari", () => {
    const input = ensureImportInput(document);
    expect(input.isConnected).toBe(true);
    expect(document.body.contains(input)).toBe(true);
    expect(input.type).toBe("file");
    expect(input.accept).toBe(IMPORT_FILE_ACCEPT);
    expect(IMPORT_FILE_ACCEPT.split(",")).toEqual(expect.arrayContaining([".json", "application/json"]));
    expect(ensureImportInput(document)).toBe(input);
  });

  it("loads Thomas's version 3 job export, including the bathroom fixtures", async () => {
    const raw = readFileSync(exportPath, "utf8");
    const save = await readImportedProject(new Blob([raw], { type: "application/json" }));
    expect(save.version).toBe(3);
    expect(save.mode).toBe("job");
    expect(save.job.router).toBe("lane");
    expect(save.job.fixtures.map((fixture) => fixture.kind)).toEqual([
      "lavatory",
      "water-closet",
      "clothes-washer",
      "shower",
    ]);
    const built = buildJobProject(save.job);
    expect(built.ok).toBe(true);
    if (built.ok) {
      expect(built.project.fixtures.map((fixture) => fixture.kind).sort()).toEqual([
        "clothes-washer",
        "lavatory",
        "shower",
        "water-closet",
      ]);
    }
  });

  it("explains invalid JSON and a file that is not a planner project", async () => {
    await expect(readImportedProject(new Blob(["{not json"]))).rejects.toThrow("That file is not valid JSON.");
    await expect(readImportedProject(new Blob(["{}"]))).rejects.toThrow("That file is not a DWV planner project.");
    await expect(readImportedProject(new Blob(["   "]))).rejects.toThrow("That file is empty.");
    expect(importFailureMessage(new Error("That file is not a DWV planner project."))).toBe(
      "That file is not a DWV planner project.",
    );
  });
});

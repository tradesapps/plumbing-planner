import { expect, it } from "vitest";
import { sizeRow } from "../src/data/fittings";
import { chooseFitting } from "../src/route";
import { createSampleProject } from "../src/sample";

it("maps a 3-inch branch into a continuous 4-inch barrel to #601", () => {
  const project = createSampleProject();
  project.stack.size = 4;
  const pick = chooseFitting(project, { ...project.runs[0], size: 3 }, "H-H", 45, true);
  expect(pick).toMatchObject({ catalogId: "wye-reducing", sizeKey: "4x3" });
  const row = sizeRow(pick.catalogId, pick.sizeKey, "ABS")!;
  expect(row.note).toEqual({ part: "601", page: 52 });
  expect([row.runUp, row.runDown, row.branch]).toEqual([6.59375, 1, 6]);
  expect(row.runUp! - row.runDown!).toBe(5.59375);
  expect(sizeRow("wye-reducing", "3x4", "ABS")).toBeNull();
});

it("keeps the two reducing branch sizes and materials distinct", () => {
  expect(sizeRow("wye-reducing", "4x3", "PVC")).toMatchObject({ runUp: 6.625, runDown: 0.6875, branch: 6 });
  expect(sizeRow("wye-reducing", "4x2", "ABS")).toMatchObject({ runUp: 5, runDown: 0.25, branch: 5.5625 });
  expect(sizeRow("wye-reducing", "4x2", "PVC")).toMatchObject({ runUp: 4.96875, runDown: 0.34375, branch: 5.53125 });
});

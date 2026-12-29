import { it, expect } from "vitest";
import { markReport } from "../src/reach/mark-panel";
import { markSearch, markSteps } from "../src/reach/mark-search";
import { connectorDemo } from "../src/reach/connector-demo";
const req = {
  firstError: 0.4,
  minimum: 0.25,
  maxCut: 4.5,
  limits: { position: 0.0625, direction: 1 },
  saw: 1 / 32,
  error: 0.5,
};
it("accounts for every mark once across continuation and reports an incomplete search", () => {
  const r = { ...req, limits: { position: 1, direction: 1 } };
  const x = markSteps(connectorDemo(), r, 193);
  const rows: ReturnType<typeof markSearch>["rows"] = [];
  let next = x.next();
  while (!next.done) {
    const { row, total } = next.value;
    if (row) {
      rows.push(row);
      if (rows.length === 12) {
        expect(total).toBeGreaterThan(12);
        expect(markReport(rows, total)).toContain(total - 12 + " untried");
      }
    }
    next = x.next();
  }
  expect(rows).toEqual(next.value.rows);
  expect(new Set(rows.map((x) => x.cut)).size).toBe(rows.length);
  expect(markReport(rows, rows.length)).toContain("0 untried");
});
it("keeps a partial fit and separates open marks from excluded marks", () => {
  const s = connectorDemo(),
    first = markSearch(s, req, 1);
  expect(markReport(first.rows, 3)).toContain(
    "1 fit · 0 excluded · 0 unresolved · 2 untried",
  );
  const miss = markSearch(s, { ...req, firstError: 0.5 });
  expect(markReport(miss.rows, 3)).toContain("No matching sixteenth");
  expect(markReport(markSearch(s, req, 3, 0).rows, 3)).toContain("unresolved");
});

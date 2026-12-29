import { it, expect } from "vitest";
import { connectorDemo } from "../src/reach/connector-demo";
import {
  searchConnector,
  applyConnectorPick,
} from "../src/reach/connector-search";
import { read } from "../src/reach/session";
import { build } from "../src/reach/model";
it("reaches the end with a shorter pipe then reuses it after reload", () => {
  const s = connectorDemo();
  const r = {
    firstError: 0.4,
    minimum: 0.25,
    maxCut: 4.5,
    limits: { position: 0.0625, direction: 1 },
    saw: 1 / 32,
    error: 0.5,
  };
  expect(build(s.pose).cut).toBe(4.75);
  const a = searchConnector(s, r);
  expect(a.best?.mode).toBe("new");
  expect(a.best?.cut).toBeCloseTo(4.25);
  const pick = { mode: "new" as const, roll: 23.456, turn: -75, cut: 4.25 };
  expect(() =>
    applyConnectorPick(s, { ...r, firstError: 0.5 }, pick, "first"),
  ).toThrow();
  const saved = read(JSON.stringify(applyConnectorPick(s, r, pick, "first")));
  const b = searchConnector(saved, r);
  expect(b.best?.mode).toBe("existing");
  expect(b.best?.cut).toBe(4.25);
  expect(b.firstError).toBe(0);
  expect(saved.locks.pipe).toBe("free");
  expect(connectorDemo()).toEqual(s);
});

import { it, expect } from "vitest";
import { demo } from "../../src/pass/receiver";
import { defaults, connection, packet } from "../../src/pass/connection";

const site = demo(),
  trial = { ...defaults, scenario: "centers" as const };
it("separates the original wood conflict, diameter allowance and hypothetical clear trial", () => {
  const a = connection(site, defaults);
  expect(a.reason).toBe("wood");
  expect(a.screen.gap).toBeLessThan(-1);
  expect(() => packet(a)).toThrow();
  const b = connection(site, trial);
  expect(b.reason).toBe("allowance");
  expect(b.screen.gap).toBeGreaterThan(0.04);
  expect(b.screen.extra).toBeLessThan(-0.03);
  const c = connection(site, { ...trial, scenario: "wider" });
  expect(c.reason).toBe("clear");
  expect(c.screen.extra).toBeGreaterThan(0);
  expect(c.plan.pipes).toEqual(b.plan.pipes);
  expect(c.site.section.gates[0].diameter).toBe(2.5625);
  expect(site.section.gates[0].diameter).toBe(2.5);
  expect(b.site.section.gates).toEqual(
    connection(site, { ...trial, cut: 4, source: "table", station: 70 }).site
      .section.gates,
  );
});
it("holds both ends of the inlet when recovering a new connector and wye station on either hand", () => {
  for (const dir of [1, -1]) {
    const s = {
      ...site,
      main: { ...site.main, x: 38 * dir },
      section: {
        ...site.section,
        gates: site.section.gates.map((h) => ({ ...h, x: h.x * dir })),
      },
    };
    const start = connection(s, trial);
    const hold = start.plan.pipes.feed;
    const q = connection(s, { ...trial, station: 65, source: "table", hold });
    expect(q.reason).toBe("allowance");
    expect(q.error).toBeLessThan(1e-9);
    expect(q.cut).toBeCloseTo(2.02625, 9);
    expect(
      q.plan.pipes.parallel.length - start.plan.pipes.parallel.length,
    ).toBeCloseTo(41 / q.k.c, 9);
    expect(packet(q).hold).toEqual(hold);
    const b = connection(s, { ...trial, hold, side: -1 });
    expect(b.reason).toBe("pin");
    expect(b.draw).toBe(false);
    expect(
      connection(s, {
        ...trial,
        hold: { a: hold.a.clone().setY(0), b: hold.b },
      }).pinOK,
    ).toBe(false);
  }
});
it("rejects layouts past a pipe end without drawing reversed lengths", () => {
  expect(connection(site, { ...trial, station: 2 }).reason).toBe("space");
  expect(connection(site, { ...trial, side: -1 }).reason).toBe("turn");
  expect(connection(site, { ...trial, station: 2 }).draw).toBe(false);
});

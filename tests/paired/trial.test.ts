import { describe, expect, it } from "vitest";
import { holds, pin } from "../../src/paired/assembly";
import {
  examples,
  settings,
  solve,
  select,
  sensitivity,
  serialize,
  restore,
} from "../../src/paired/trial";

describe("testing the site's opening measurements", () => {
  it("distinguishes preset exhaustion, an interrupted run and a very short gap", () => {
    expect(solve({ ...settings, policy: "menu" }).query.answer).toBe(
      "menu-miss",
    );
    expect(solve({ ...settings, budget: 64 }).query.answer).toBe("cutoff");
    const row = select(solve(settings))!;
    expect(row.choice.window?.tape).toBe(null);
    expect(row.choice.gap).toBeCloseTo(0.00235934244, 9);
    expect(sensitivity(row, 0).verdict).toBe("clear");
    expect(sensitivity(row, 1 / 32).verdict).toBe("allowance");
    const tape = select(solve({ ...settings, policy: "tape" }))!;
    expect(tape.choice.cut).toBe(3.1875);
    expect(tape.choice.B.grade).not.toBe(row.choice.B.grade);
    expect(sensitivity(tape, 0).atMinimum).toBe(true);
  });
  it("only shows a near miss if the wood clears and replays the worst bore movement at fixed settings", () => {
    const trial = solve({ ...settings, site: examples.near.site });
    const row = select(trial)!;
    expect(trial.query.fit).toHaveLength(0);
    expect(row.choice.status).toBe("reserve");
    for (const e of [0, 1 / 64, 1 / 32, 1 / 16]) {
      const radius = examples.near.site.A.diameter / 2;
      const { a, z } = row.r.A.model.pipe.drop;
      const k = (z.x - a.x) / (z.y - a.y);
      const worst = Math.max(
        ...[-e, e].flatMap((u) =>
          [-0.75, 1.5].map((h) =>
            Math.abs(a.x + (h - a.y) * k - (examples.near.site.A.x + u)),
          ),
        ),
      );
      const remaining = radius - worst - (2.375 * Math.hypot(1, k)) / 2;
      expect(sensitivity(row, e).air).toBeCloseTo(remaining, 10);
    }
    expect(sensitivity(row, 1 / 16).verdict).toBe("contact");
    const blocked = solve({ ...settings, site: examples.blocked.site });
    expect(blocked.query.answer).toBe("openings-block-patterns");
    expect(select(blocked)).toBeNull();
  });
  it("preserves held cuts and refuses to fit a moved drop silently", () => {
    const s = { ...settings, site: examples.original.site };
    const p = pin(select(solve(s))!.r, "B.drop");
    const pinned = solve({ ...s, pins: [p] });
    const { t } = restore(JSON.parse(JSON.stringify(serialize(pinned))));
    expect(t.entries.length).toBeGreaterThan(0);
    t.entries.forEach((_, i) => expect(holds(select(t, i)!.r, [p])).toBe(true));
    expect(solve({ ...settings, pins: [p] }).entries).toHaveLength(0);
  });
  it("rejects changed cuts, invalid settings, corrupt verdicts and out-of-range selections", () => {
    const record = serialize(solve(settings), 1);
    const { t, index } = restore(JSON.parse(JSON.stringify(record)));
    expect(serialize(t, index)).toEqual(record);
    expect(() => restore({ ...record, index: 2 })).toThrow();
    expect(() => restore({ ...record, verdict: "cutoff" })).toThrow();
    expect(() => solve({ ...settings, error: -1 })).toThrow();
    expect(() =>
      solve({
        ...settings,
        site: { ...settings.site, A: { x: 21.00000001, diameter: 2.625 } },
      }),
    ).toThrow();
    const copy = JSON.parse(JSON.stringify(record));
    copy.ends.bridge.z.x += 0.01;
    expect(() => restore(copy)).toThrow();
    record.selected!.A.grade = 0.1;
    expect(() => restore(record)).toThrow();
  });
  it("round trips the absence of a witness without inventing endpoints", () => {
    const q = serialize(solve({ ...settings, budget: 0 }));
    expect(q.ends).toBeNull();
    expect(restore(q).t.query.answer).toBe("cutoff");
    expect(() => restore({ ...q, ends: {} })).toThrow();
  });
});

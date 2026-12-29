import { it, expect } from "vitest";
import doc from "../examples/covered-lengths.json";
import { read } from "../src/reach/session";
import { coveredLengths } from "../src/reach/two-covered";
import { twoGuardedMarks } from "../src/reach/two-guarded-marks";
import { placeOutlet } from "../src/reach/outlet-proposal";
import { replay } from "./reach/reference";
const s = read(JSON.stringify(doc.start)),
  r = doc.commands[0],
  e = r.errors;
it("finds continuous pairs when no tape pair works", () => {
  const x = coveredLengths(s, r.point, r, e, r.connector);
  expect(twoGuardedMarks(s, r.point, r, e).count).toBe(0);
  expect(x.selected!.outlet[0]).toBeCloseTo(5.767518859, 8);
  expect(x.selected!.outlet[1]).toBeCloseTo(5.782555236, 8);
  for (const w of [...x.ends!, x.middle!, x.selected!]) {
    expect(placeOutlet(s, w.cmd).pose.gap).toBeCloseTo(w.fit.pose.gap, 11);
  }
  expect(coveredLengths(s, r.point, r, e, 4.6).selected).toBeNull();
  expect(coveredLengths(s, r.point, { ...r, degrees: 0 }, e).span).toBeNull();
  expect(
    coveredLengths(s, r.point, { ...r, minimumFall: 10 }, e).span,
  ).toBeNull();
  expect(
    coveredLengths(s, r.point, { ...r, tolerance: 0.01 }, e).span,
  ).toBeNull();
  expect(() =>
    coveredLengths({ ...s, locks: { ...s.locks, pipe: "pin" } }, r.point, r, e),
  ).toThrow();
});
it("agrees with independent full corner distances and interval endpoints", () => {
  for (const angle of [22.5, 45] as const) {
    const p = { ...s.pose, angle, turn: 45.19, roll: 7 };
    const job = { ...s, pose: p };
    const end = (link: number, cut: number, t: number) => {
      const v = replay({ ...p, gap: link - 1.5, turn: t });
      return v.slice(0, 3).map((x, i) => x + (cut - 0.75) * v[i + 3]);
    };
    const link = 4.217,
      cut = 5.332;
    const point = end(link, cut, p.turn);
    const query = { ...r, axis: replay(p).slice(3), tolerance: 0.064 };
    const miss = (c: number, l: number) => {
      let worst = 0;
      for (const dc of [-e.connector, e.connector])
        for (const dl of [-e.outlet, e.outlet])
          for (const t of [p.turn - e.turn, p.turn + e.turn]) {
            const v = end(c + dc, l + dl, t);
            worst = Math.max(
              worst,
              Math.hypot(...point.map((x, i) => x - v[i])),
            );
          }
      return worst;
    };
    for (const bounds of [
      query,
      { ...query, minCut: 5.29, maxConnector: 4.26 },
    ]) {
      const x = coveredLengths(job, point, bounds, e);
      const [a, b] = x.span!;
      for (let i = 0; i <= 40; i++) {
        const c = i === 40 ? b : a + ((b - a) * i) / 40;
        const [l, u] = cutRegion(job, point, bounds, e, c).selected!.outlet;
        expect(miss(c, l)).toBeLessThanOrEqual(query.tolerance + 1e-9);
        expect(miss(c, u)).toBeLessThanOrEqual(query.tolerance + 1e-9);
        if (l > bounds.minCut + e.outlet + 1e-7)
          expect(miss(c, l - 1e-6)).toBeGreaterThan(query.tolerance);
        expect(miss(c, u + 1e-6)).toBeGreaterThan(query.tolerance);
      }
      for (let i = -24; i <= 24; i++) {
        const c = link + i * 0.01;
        const row = cutRegion(job, point, bounds, e, c).selected;
        for (let j = -24; j <= 24; j++) {
          const l = cut + j * 0.01;
          const ok =
            c + e.connector <= bounds.maxConnector &&
            l - e.outlet >= bounds.minCut &&
            miss(c, l) <= query.tolerance;
          expect(!!row && l >= row.outlet[0] && l <= row.outlet[1]).toBe(ok);
        }
      }
    }
    const zero = { connector: 0, outlet: 0, turn: 0 };
    expect(
      coveredLengths(job, point, { ...query, tolerance: 0 }, zero).middle!.fit
        .connector,
    ).toBeCloseTo(link, 9);
    const only = coveredLengths(
      job,
      point,
      {
        ...query,
        minConnector: link,
        maxConnector: link,
        minCut: cut,
        maxCut: cut,
      },
      zero,
    );
    expect(only.span![0]).toBeCloseTo(link, 10);
    expect(only.middle!.fit.outlet).toBeCloseTo(cut, 10);
  }
});
import { cutRegion } from "../src/reach/two-covered";
it("replays chart edges at arbitrary connector cuts and singleton stock", () => {
  for (const q of [r, { ...r, minConnector: 4.52, maxConnector: 4.54 }]) {
    const area = cutRegion(s, q.point, q, e);
    if (!area.span) throw Error(area.failure);
    const [a, b] = area.span;
    if (q !== r) expect(b - a).toBeLessThan(1e-12);
    for (let i = 0; i <= 80; i++) {
      const c = i === 80 ? b : a + ((b - a) * i) / 80;
      for (const l of area.section(c)) {
        const w = area.preview(c, l);
        expect(w.fit.connector).toBeCloseTo(c, 10);
        expect(w.fit.outlet).toBeCloseTo(l, 10);
        expect(placeOutlet(s, { ...w.cmd, pin: "pipe" }).locks.pipe).toBe(
          "pin",
        );
      }
    }
    expect(() => area.section(b + 0.000001)).toThrow();
    expect(() => area.preview(a, area.section(a)[0] - 0.000001)).toThrow();
  }
});
it("uses the coarsest common fractional marks and keeps both errors", () => {
  const x = coveredLengths(s, r.point, r, e);
  expect(x.tape!.totals.map((t) => t.count)).toEqual([0, 1, 1, 13]);
  const best = x.tape!.choice!;
  expect(best.connector).toBe("4 17/32″");
  expect(best.outlet).toBe("5 25/32″");
  expect(best.witness.check.covered).toBe(true);
  expect(
    coveredLengths(
      s,
      r.point,
      { ...r, minConnector: 4.52, maxConnector: 4.54 },
      e,
    ).tape!.choice,
  ).toBeNull();
});
it("compares counts and ranked settings with exhaustive independent tape and saw endpoints", () => {
  for (const angle of [22.5, 45] as const) {
    const pose = { ...s.pose, angle, turn: 60 };
    const tip = (link: number, l: number, turn: number) => {
      const v = replay({ ...pose, gap: link - 1.5, turn });
      return v.slice(0, 3).map((x, i) => x + (l - 0.75) * v[3 + i]);
    };
    const point = tip(4.531, 5.77, 60);
    for (const tolerance of [0.029, 0.036, 0.05, 0.08]) {
      const bounds = {
        ...r,
        axis: replay(pose).slice(3),
        minConnector: 4.45,
        maxConnector: 4.61,
        minCut: 5.65,
        maxCut: 5.87,
        tolerance,
      };
      const { tape } = coveredLengths({ ...s, pose }, point, bounds, e);
      let picked = false;
      for (const n of [16, 32, 64, 128]) {
        const hits = [];
        for (let i = Math.ceil(4.46 * n); i <= 4.6 * n; i++)
          for (let j = Math.ceil(5.66 * n); j <= 5.86 * n; j++) {
            const c = i / n,
              l = j / n;
            let miss = 0;
            for (const dx of [-0.01, 0.01])
              for (const dy of [-0.01, 0.01])
                for (const t of [59.75, 60.25]) {
                  const q = tip(c + dx, l + dy, t);
                  miss = Math.max(
                    miss,
                    Math.hypot(...point.map((x, k) => x - q[k])),
                  );
                }
            if (miss <= tolerance)
              hits.push({
                c,
                l,
                miss,
                simple: Number.isInteger(16 * c) || Number.isInteger(16 * l),
              });
          }
        expect(tape?.totals.find((t) => t.denominator === n)?.count ?? 0).toBe(
          hits.length,
        );
        if (hits.length && !picked) {
          picked = true;
          hits.sort(
            (a, b) => Number(b.simple) - Number(a.simple) || a.miss - b.miss,
          );
          expect(tape!.choice!.denominator).toBe(n);
          expect(tape!.choice!.witness.fit.connector).toBe(hits[0].c);
          expect(tape!.choice!.witness.fit.outlet).toBe(hits[0].l);
        }
      }
    }
  }
});

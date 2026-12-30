import { type Vector3 } from "three";
import { crossB, crossingRecord } from "./cross-b";
import { dropB, wallPacket } from "./drop-b";
import { seatB } from "./seat-b";
import { ventSite, ventBetween } from "./vent-choice";
import { keepDiameter } from "./extra-diameter";
import { startLink } from "./fixed-posts";

type Ends = [number[], number[]];
export type Locks = { vent?: { cut: number; ends: Ends }; drop?: Ends };
export type Setup = {
  pitch?: number;
  depth: number;
  locks: Locks;
  between: boolean;
};
const layouts = [
  { bends: 3, shift: -3 / 64 },
  { bends: 3, shift: -1 / 32 },
  "left",
  "right",
  undefined,
] as const;
const stops = (a: Vector3, b: Vector3): Ends => [a.toArray(), b.toArray()];
const matches = (pair: Ends, ref: Ends) =>
  pair.every(
    (p, i) => ref[i]?.length === 3 && p.every((x, j) => x === ref[i][j]),
  ) && ref.length === 2;
export function locked(s: Setup, estimate = false) {
  let allowance: ReturnType<typeof keepDiameter> | undefined;
  const { depth, locks, between, pitch = 0.25 } = s;
  if (!Number.isFinite(pitch) || pitch < 0.25 || pitch > 0.26)
    throw Error("Check upper grade");
  if (!(depth >= 1.55 && depth <= 1.75) || typeof between !== "boolean")
    throw Error("Check chase settings");
  const { main, base, trial } = ventSite(depth);
  const drops = layouts
    .map((choice, index) => {
      const d = dropB(base, undefined, true, "print", choice);
      if (!d.pass) throw Error("Lower screen failed");
      const ends = stops(d.starts[0], d.ends[0]);
      return { index, d, choice, ends };
    })
    .filter((x) => !locks.drop || matches(x.ends, locks.drop));
  if (!drops.length) throw Error("Unknown drop pin");
  const cuts = locks.vent
    ? [locks.vent.cut]
    : Array.from({ length: 17 }, (_, i) => startLink + (i - 8) / 32);
  let coverage = "marks";
  if (locks.vent) coverage = "pinned";
  else if (between) {
    const x = ventBetween(depth, true, 2048, 0, pitch);
    coverage = x.range.status;
    if (x.t && !cuts.includes(x.t.cut)) cuts.push(x.t.cut);
    if (!x.t && estimate && coverage === "excluded") {
      allowance = keepDiameter(depth, 2048, 14, pitch);
      if (allowance.cut !== null && !cuts.includes(allowance.cut))
        cuts.push(allowance.cut);
    }
    if (!x.t) {
      const near = ventBetween(depth, false, 2048, 0, pitch);
      if (near.t && !cuts.includes(near.t.cut)) cuts.push(near.t.cut);
    }
  }
  function assess(cut: number) {
    if (!Number.isFinite(cut) || Math.abs(cut - startLink) > 0.25)
      throw Error("Check vent pin");
    const t = trial(cut, 0, pitch);
    const { q } = t;
    const vent = stops(q.row.fixed.seat, q.row.fixed.end);
    if (locks.vent && !matches(vent, locks.vent.ends))
      throw Error("Vent pin changed");
    if (q.row.fixed.status === "blocked" || q.row.physical.gap < 0) return [];
    return drops.flatMap(({ index, d, choice, ends }) =>
      (["straight", "rolled"] as const).map((turn) => {
        const over = crossB(q, d, 0, depth, turn);
        const seat = over.pass ? seatB(over, 13 / 16, "staged") : null;
        const clearance = Math.min(
          over.wall,
          over.edge,
          over.clearance,
          d.check.deckGap,
          d.allowanceGap,
        );
        const reserve = q.row.extra.reserve;
        const status = !seat?.pass
          ? "clash"
          : reserve < 0
            ? "allowance"
            : "pass";
        const short = Math.max(0, over.limit!.minimum - depth);
        const id = `${cut}/${index}/${turn}`;
        const pins = { vent: { cut, ends: vent }, drop: ends };
        return {
          id,
          q,
          d,
          choice,
          index,
          turn,
          over,
          seat,
          clearance,
          reserve,
          status,
          short,
          pins,
          cut,
        } as const;
      }),
    );
  }
  const options = cuts.flatMap(assess);
  if (!options.length) throw Error("No admissible pin");
  type Row = (typeof options)[number];
  // Keep one representative per distinct lower route and crossing hand.
  // A measured allowance deficit never counts as a full pass.
  function best(status: Row["status"]) {
    const score = (r: Row) =>
      status === "clash" ? -r.short : Math.min(r.clearance, r.reserve);
    const rows = options
      .filter((r) => r.status === status)
      .sort(
        (a, b) =>
          score(b) - score(a) ||
          a.d.parts.length - b.d.parts.length ||
          Math.abs(a.cut - startLink) - Math.abs(b.cut - startLink),
      );
    return rows.filter(
      (r, i) =>
        i === rows.findIndex((o) => o.index === r.index && o.turn === r.turn),
    );
  }
  const full = best("pass"),
    near = best("allowance"),
    clashes = best("clash");
  const pick = full[0] ?? near[0] ?? clashes[0];
  const original = options.find(
    (r) =>
      r.cut === (locks.vent?.cut ?? startLink) &&
      r.index === drops[0].index &&
      r.turn === "rolled",
  );
  return {
    options,
    full,
    near,
    clashes,
    pick,
    original,
    coverage,
    main,
    cuts,
    allowance,
  };
}
export type LockRow = ReturnType<typeof locked>["pick"];
export function lockedPacket(s: Setup, id: string) {
  const m = locked(s),
    row = m.options.find((r) => r.id === id);
  if (!row || row.status !== "pass" || !row.seat?.pass)
    throw Error("Only current screened options");
  const { initial } = m.main;
  return {
    ...wallPacket(row.q, undefined, true, "print", row.choice),
    ...crossingRecord(row.over, row.seat),
    scope:
      "Synthetic wall, staged final strokes. Fixed B feed and diagonal, A riser and six stud faces. Loose B top. No field, access, approval or vent verdict.",
    selection: { setup: s, id, turn: row.turn, ends: row.pins, cut: row.cut },
    pins: {
      hold: "b",
      fixedFeed: initial.B.pipes.feed,
      initialB: initial.B.pipes.diagonal,
      riser: [initial.row.fixed.base.t.seat, initial.row.fixed.start],
      holes: initial.row.posts.map((h) => h.p),
      vent: s.locks.vent?.ends,
      drop: s.locks.drop,
    },
  };
}

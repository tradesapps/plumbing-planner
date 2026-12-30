import { locked, lockedPacket, type Setup } from "../src/pass/locked";
const baseline: Setup = { depth: 1.625, locks: {}, between: true };
const initial = locked(baseline);
const fixed = initial.original!.pins.vent;
const drops = Array.from(
  { length: 5 },
  (_, i) => initial.full.find((r) => r.index === i)!.pins.drop,
);
for (const depth of [1.625, 1.571, 1.570609, 1.57, 1.567]) {
  for (const between of [true, false]) {
    for (const vent of [undefined, fixed])
      for (const drop of [undefined, ...drops]) {
        const s = { depth, between, locks: { vent, drop } };
        const m = locked(s);
        const records = m.options.map((r) => ({
          vent: r.pins.vent.ends,
          drop: r.pins.drop,
          cut: r.cut,
          turn: r.turn,
          status: r.status,
          short: r.short,
          reserve: r.reserve,
          axis: r.q.row.fixed.out.toArray(),
        }));
        console.log(
          JSON.stringify({
            s,
            holes: m.main.initial.row.posts.map((h) => h.p),
            records,
            passes: m.full.map((r) => lockedPacket(s, r.id)),
          }),
        );
      }
  }
}

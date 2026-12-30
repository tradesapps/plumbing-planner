import { readFileSync } from "node:fs";
import { locked, lockedPacket, type Setup } from "../src/pass/locked";
import { ventSite, ventBetween } from "../src/pass/vent-choice";
const initial = locked({ locks: {}, depth: 1.625, between: true });
const site = ventSite(1.625);
const drops = Array.from(
  { length: 5 },
  (_, i) => initial.full.find((r) => r.index === i)!.pins.drop,
);
for (const line of readFileSync("tests/pass/pins/frozen.ndjson", "utf-8")
  .trim()
  .split("\n")) {
  const { request } = JSON.parse(line);
  const { cut, depth } = request;
  const { seat, end } = site.trial(cut, 0).q.row.fixed;
  const vent = { cut, ends: [seat.toArray(), end.toArray()] } as NonNullable<
    Setup["locks"]["vent"]
  >;
  const drop = drops[request.drop];
  function attempt(s: Setup) {
    const m = locked(s);
    const r = m.pick;
    const records = m.options.map((v) => ({
      index: v.index,
      turn: v.turn,
      ends: v.pins,
      status: v.status,
      minimum: v.over.limit!.minimum,
      reserve: v.reserve,
      wood: v.q.row.physical.gap,
    }));
    return {
      coverage: m.coverage,
      physical:
        m.coverage === "excluded"
          ? ventBetween(depth, false).range.status
          : null,
      status: r.status,
      records,
      chosen: r.id,
      packet: r.status === "pass" ? lockedPacket(s, r.id) : null,
    };
  }
  console.log(
    JSON.stringify({
      request,
      drop,
      vent,
      held: attempt({ locks: { vent, drop }, depth, between: true }),
      grid: attempt({ locks: { drop }, depth, between: false }),
      released: attempt({ locks: { drop }, depth, between: true }),
    }),
  );
}

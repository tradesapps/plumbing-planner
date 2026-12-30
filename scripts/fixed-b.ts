import { branchStudy, branchPacket } from "../src/pass/fixed-b";
const s = branchStudy();
for (let i = -64; i <= 64; i++)
  for (const held of [true, false]) {
    const shift = i / 512;
    const { over, t, status, station, cut } = s.at(shift, held);
    const f = t.q.row.fixed;
    const packet = status === "conditional" ? branchPacket(shift, held) : null;
    console.log(
      JSON.stringify({
        held,
        shift,
        datum: s.datum,
        station,
        cut,
        status,
        packet,
        vent: [f.seat, f.end],
        out: f.out,
        first: f.first,
        corner: f.corner,
        third: f.fitting!.third,
        pipes: over.pipes,
        holes: t.q.row.posts.map((h) => h.p),
        gap: over.clearance,
      }),
    );
  }

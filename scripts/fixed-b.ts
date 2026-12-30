import { branchStudy, branchPacket } from "../src/pass/fixed-b";
const s = branchStudy();
const sweep = process.argv.includes("--rise");
for (const pitch of sweep
  ? Array.from({ length: 21 }, (_, i) => (500 + i) / 2000)
  : [0.25])
  for (let i = -64; i <= 64; i += sweep ? 8 : 1)
    for (const held of [true, false]) {
      const shift = i / 512;
      const { over, t, status, station, cut } = s.at(shift, held, pitch);
      const f = t.q.row.fixed;
      const packet =
        status === "conditional" ? branchPacket(shift, held, pitch) : null;
      console.log(
        JSON.stringify({
          held,
          pitch,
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

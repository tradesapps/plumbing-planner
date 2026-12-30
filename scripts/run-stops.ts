import { wallPacket } from "../src/pass/drop-b";
import { crossingRecord } from "../src/pass/cross-b";
import { challenges, comparePins } from "../src/pass/locked-replay";
import { stayLevel, levelPacket } from "../src/pass/run-stops";
for (const p of challenges) {
  const s = comparePins(p.id)[0].s;
  const r = stayLevel(s);
  const v = r.pick;
  const diagnostic =
    r.status === "allowance"
      ? {
          ...wallPacket(v.q, undefined, true, "print", v.choice),
          ...crossingRecord(v.over, v.seat!),
          pins: {
            hold: "b",
            fixedFeed: r.result.main.initial.B.pipes.feed,
            initialB: r.result.main.initial.B.pipes.diagonal,
          },
        }
      : null;
  console.log(
    JSON.stringify({
      request: p,
      diagnostic,
      status: r.status,
      full: r.full?.status,
      bare: r.bare?.status,
      a: r.first,
      b: r.pick.q.row.fixed.fitting,
      drift: r.drift,
      changed: r.config,
      checked: (r.full?.checked ?? 0) + (r.bare?.checked ?? 0),
      packet: r.status === "pass" ? levelPacket(s) : null,
    }),
  );
}

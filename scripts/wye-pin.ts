import { branchStudy } from "../src/pass/fixed-b";
import { pinFor, solvePin, pinnedPacket } from "../src/pass/wye-pin";
const s = branchStudy();
for (const { fixed } of s.marks) {
  for (const r of s.pitches(fixed.shift, true).options) {
    const p = pinFor(r);
    const q = solvePin(s, p, true);
    console.log(
      JSON.stringify({
        pin: p,
        cut: q.cut,
        grade: q.rise,
        ratio: q.ratio,
        floor: q.floor,
        axis: q.row.t.q.row.fixed.out,
        status: q.row.status,
        shift: fixed.shift,
        parts: q.row.over.pipes,
      }),
    );
  }
}
for (const [held, mode] of [
  [false, "a"],
  [false, "b"],
  [true, "b"],
] as const)
  console.log(JSON.stringify(pinnedPacket(held, mode)));

import { challenges, comparePins } from "../src/pass/locked-replay";
import { surveyRun } from "../src/pass/run-survey";
import { wallPacket } from "../src/pass/drop-b";
import { crossingRecord } from "../src/pass/cross-b";
for (const p of challenges) {
  const setup = comparePins(p.id)[0].s;
  for (const gain of [0, 1 / 32, 1 / 16]) {
    const { proof, status, shapeOnly, depth, full, physical, first } =
      surveyRun(setup, gain);
    const v = proof?.row;
    const diagnostic = v
      ? {
          ...wallPacket(v.q, undefined, true, "print", v.choice),
          ...crossingRecord(v.over, v.seat!),
          pins: {
            hold: "b",
            fixedFeed: proof.result.main.initial.B.pipes.feed,
            initialB: proof.result.main.initial.B.pipes.diagonal,
          },
        }
      : null;
    console.log(
      JSON.stringify({
        request: p,
        gain,
        depth,
        status,
        shapeOnly,
        first,
        full: full.status,
        physical: physical?.status,
        checked: full.checked + (physical?.checked ?? 0),
        diagnostic,
      }),
    );
  }
}

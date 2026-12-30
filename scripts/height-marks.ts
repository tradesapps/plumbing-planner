import { challenges, comparePins } from "../src/pass/locked-replay";
import { heightMarks } from "../src/pass/run-survey";
import { wallPacket } from "../src/pass/drop-b";
import { crossingRecord } from "../src/pass/cross-b";
for (const request of challenges) {
  const s = comparePins(request.id)[0].s;
  const { tried, status } = heightMarks(s);
  console.log(
    JSON.stringify({
      request,
      status,
      marks: tried.map(({ shift, study }) => {
        const v = study.proof?.row;
        const diagnostic =
          study.status === "pass" && v
            ? {
                ...wallPacket(v.q, undefined, true, "print", v.choice),
                ...crossingRecord(v.over, v.seat!),
                pins: {
                  hold: "b",
                  fixedFeed: study.proof.result.main.initial.B.pipes.feed,
                  initialB: study.proof.result.main.initial.B.pipes.diagonal,
                },
              }
            : null;
        return {
          shift,
          diagnostic,
          judge: study.full.status,
          first: study.first,
          shapeOnly: study.shapeOnly,
        };
      }),
    }),
  );
}

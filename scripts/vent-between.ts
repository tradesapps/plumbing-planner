import { ventBetween } from "../src/pass/vent-choice";
import { wallPacket } from "../src/pass/drop-b";
import { crossingRecord } from "../src/pass/cross-b";
for (const extra of [
  1.5625, 1.567856, 1.567857, 1.56786, 1.57, 1.570608, 1.570609, 1.57061, 1.571,
  1.59375,
]) {
  for (const full of [false, true]) {
    const { range, t, main } = ventBetween(extra, full);
    const { initial } = main;
    const packet = t?.seat
      ? {
          ...wallPacket(t.q, undefined, true, "print", "left"),
          ...crossingRecord(t.over, t.seat),
          pins: {
            hold: "b",
            fixedFeed: initial.B.pipes.feed,
            initialB: initial.B.pipes.diagonal,
          },
        }
      : null;
    console.log(
      JSON.stringify({
        extra,
        full,
        status: range.status,
        cut: t?.cut,
        packet,
      }),
    );
  }
}

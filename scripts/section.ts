import { section, sectionPacket } from "../src/pass/section";
import { measurements } from "../src/pass/reading";
const trials = measurements.flatMap((m, index) =>
  [false, true].map((between) => {
    const t = section(index, between, false);
    return {
      index,
      between,
      ...m,
      status: t.status,
      packet: t.status === "blocked" ? null : sectionPacket(t),
    };
  }),
);
console.log(JSON.stringify(trials));

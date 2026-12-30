import { direct } from "../src/pass/direct";
import { headerSite } from "../src/pass/head";
import { fixedPacket, tapeRows, template } from "../src/pass/fixed-posts";
import { postRange } from "../src/pass/post-range";

const base = template(direct(headerSite().site, "inclined", "table", 1, 2.625));
const rows = [];
for (const [shift, error] of [
  [-1 / 64, -7 / 64],
  [-1 / 128, -10 / 256],
  [0, 1 / 8],
  ...Array.from({ length: 7 * 9 }, (_, i) => [
    (Math.floor(i / 9) - 3) / 64,
    ((i % 9) - 4) / 32,
  ]),
]) {
  const tape = tapeRows(base, shift, error);
  for (const full of [false, true]) {
    const result = postRange(shift, error, full);
    const hits = tape.filter(
      (a) =>
        a.fixed.status === "conditional" ||
        (!full && a.fixed.status === "allowance"),
    ).length;
    if (hits && result.status === "excluded") throw Error("Lost tape hit");
    const { witness, ...audit } = result;
    rows.push({
      shift,
      error,
      full,
      hits,
      ...audit,
      packet: witness ? fixedPacket(witness) : null,
    });
  }
}
console.log(
  JSON.stringify({ seed: base.start, holes: base.hits.map((q) => q.p), rows }),
);

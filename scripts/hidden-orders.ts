// Receive only placement constraints. The grader keeps the IDs, groups,
// specified orders, original successes and shallow control labels.
import { readFileSync } from "node:fs";
import { recoverReturn, type Challenge } from "../src/triple/return-batch";
import { ordersFor } from "../src/triple/overshoot";

type Input = Pick<Challenge, "gate"> & Omit<Challenge["s"], "turns">;
const rows: Input[] = JSON.parse(readFileSync(0, "utf8"));
for (const [index, row] of rows.entries()) {
  if (Object.keys(row).sort().join() !== "end,gate,source,startY,x")
    throw Error("Unexpected input fields");
  const { gate, x, startY, source, end } = row;
  for (const turns of ordersFor("all")) {
    const s = { x, startY, source, end, turns };
    const { p, proof, status } = recoverReturn({ id: "", group: "", gate, s });
    console.log(
      JSON.stringify({
        index,
        turns,
        status,
        boxes: proof.boxes,
        build: p?.build ?? null,
      }),
    );
  }
}

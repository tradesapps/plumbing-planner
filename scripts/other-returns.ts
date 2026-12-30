import { readFileSync } from "node:fs";
import { recoverReturn, type Challenge } from "../src/triple/return-batch";
import { ordersFor } from "../src/triple/overshoot";
for (const id of ["A05", "A21", "A27", "B18", "B31"]) {
  const rows = JSON.parse(
    readFileSync("tests/triple/returns/" + id[0] + "-inputs.json", "utf8"),
  ) as Challenge[];
  const q = rows.find((v) => v.id === id)!;
  for (const turns of ordersFor("all")) {
    const s = { ...q.s, turns };
    const { p, proof, status } = recoverReturn({ ...q, s });
    console.log(
      JSON.stringify({
        id,
        turns,
        status,
        boxes: proof.boxes,
        build: p?.build ?? null,
      }),
    );
  }
}

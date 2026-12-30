import { orderBlock } from "../src/pass/order-block";
import { branchStudy } from "../src/pass/fixed-b";
import { pinnedPacket } from "../src/pass/wye-pin";
const s = branchStudy();
console.log(
  JSON.stringify({
    upright: s.at(0, true).over.pipes[2],
    profiles: [false, true].flatMap((rotated) =>
      [1.25, 1.1875, 1.15625, 1.125].map((radius) =>
        orderBlock(s, rotated, radius, true),
      ),
    ),
    cases: [orderBlock(s, false), orderBlock(s, true)],
    witness: pinnedPacket(true, "b"),
  }),
);

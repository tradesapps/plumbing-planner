import { orderBlock } from "../src/pass/order-block";
import { branchStudy } from "../src/pass/fixed-b";
import { pinnedPacket } from "../src/pass/wye-pin";
const s = branchStudy();
console.log(
  JSON.stringify({
    cases: [orderBlock(s, false), orderBlock(s, true)],
    witness: pinnedPacket(true, "b"),
  }),
);

import { branchStudy } from "../src/pass/fixed-b";
import { tailBlock } from "../src/pass/tail-block";
import { pinnedPacket } from "../src/pass/wye-pin";
const s = branchStudy();
console.log(
  JSON.stringify({
    original: tailBlock(s, false),
    alternate: tailBlock(s, true, 128),
    witness: pinnedPacket(true, "b"),
  }),
);

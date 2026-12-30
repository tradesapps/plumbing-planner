import { branchStudy } from "../src/pass/fixed-b";
import { liftStudy } from "../src/pass/lift";
const { mirror, tube, cover, sample } = liftStudy(branchStudy());
console.log(
  JSON.stringify({
    pin: mirror.pin,
    tube,
    cover: cover(),
    rows: Array.from({ length: 129 }, (_, i) => sample((i - 64) / 512)),
  }),
);

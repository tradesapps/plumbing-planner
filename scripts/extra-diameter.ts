import { keepDiameter } from "../src/pass/extra-diameter";
import { ventRecord, ventSite } from "../src/pass/vent-choice";
for (const depth of [
  1.567, 1.568, 1.569, 1.57, 1.5706, 1.570609, 1.571, 1.625,
]) {
  const x = keepDiameter(depth);
  const site = ventSite(depth);
  const packet =
    x.cut === null ? null : ventRecord(site.main, site.trial(x.cut, 0), false);
  console.log(JSON.stringify({ depth, x, packet }));
}

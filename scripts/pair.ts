import { coverage } from "../src/paired/spacing";
import { compareStops } from "../src/paired/datum";
import { restore, serialize } from "../src/paired/trial";
import { readFileSync } from "node:fs";
import { findPair, original, reproduce } from "../src/paired/search";
import { openPlan, pack, unpack } from "../src/paired/plan";

const path = process.argv[2],
  params = path ? JSON.parse(readFileSync(path, "utf8")) : { site: original };
if (
  params.schema === "reach-site-1" ||
  params.schema === "reach-site-2" ||
  params.schema === "reach-site-3"
) {
  const { t, index } = restore(params);
  console.log(JSON.stringify(serialize(t, index), null, 2));
} else if (params.schema === "reach-pair-1") {
  const p = unpack(params);
  console.log(
    JSON.stringify(
      {
        status: p.chosen.status,
        comparison: ["fit", "reserve"].includes(p.chosen.status)
          ? compareStops(p.chosen, p.pins)
          : null,
        remaining: p.verified.length,
        pins: p.pins.length,
        cut: p.cut,
      },
      null,
      2,
    ),
  );
} else {
  const data = findPair(params.site, params.budget, [], params.policy);
  const choice = data.fit[0] ?? data.near[0];
  const checked = choice ? reproduce(params.site, choice) : null;
  const standard = (["A", "B"] as const).every(
    (side) =>
      params.site[side].x === original[side].x &&
      params.site[side].diameter === original[side].diameter,
  );
  const saved =
    standard && !params.site.vents && choice && choice.offsetSide !== "B"
      ? pack(openPlan("fixed", [], choice, choice.cut))
      : undefined;
  console.log(
    JSON.stringify(
      {
        ...data,
        spacing: coverage(params.site),
        selected: choice,
        comparison: checked ? compareStops(checked.r) : null,
        ends: checked
          ? Object.fromEntries(
              Object.entries(checked.r.cuts).map(([id, p]) => [
                id,
                { a: p.a, z: p.z, size: p.size },
              ]),
            )
          : null,
        check: checked?.c ?? null,
        viewerRecord: saved,
        scope:
          "Only the selected policy. Spacing bounds cover direct and bends on A. An empty menu cannot rule out other routes.",
      },
      null,
      2,
    ),
  );
}

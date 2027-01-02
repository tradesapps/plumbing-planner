// Generate display and recheck data from synthetic fixtures, or pass a
// private terminal-only JSON on stdin. The latter never enters the build.
import { readFileSync } from "node:fs";
import { run, intake, samples, type Sample } from "../src/network/run";
const [id, mode, amount] = process.argv.slice(2);
if (id === "input") {
  const site = intake(JSON.parse(readFileSync(0, "utf8")));
  if (mode === "pitch") {
    for (const s of site.sources)
      if (s.axis && !s.vent && s.axis.y === 0)
        s.axis.y = -Math.hypot(s.axis.x, s.axis.z) / 48;
    site.nominalPitch = true;
  } else if (mode === "head") {
    for (const s of site.sources)
      if (s.axis && s.axis.y < 0 && !s.axis.x && !s.axis.z)
        s.point.y = site.out.point.y + Number(amount);
    site.nominalPitch = true;
  } else if (mode) throw Error("Unknown sensitivity");
  console.log(
    JSON.stringify(
      run(mode || id, site, mode ? { step: 15, beam: 36, work: 48000 } : {}),
    ),
  );
} else {
  for (const name of id ? [id] : Object.keys(samples)) {
    if (!Object.hasOwn(samples, name)) throw Error("Unknown case");
    console.log(JSON.stringify(samples[name as Sample]()));
  }
}

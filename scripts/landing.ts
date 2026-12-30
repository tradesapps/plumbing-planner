import controls from "../tests/landing/frozen.json";
import { baseline, trial, placements, grid } from "../src/landing/join";
import { fixed, type Terminal } from "../src/landing/model";

function recover(end: Terminal) {
  const j = baseline(end);
  const choices = placements(j).choices;
  const found = choices
    .map((b) => trial(j, (b.low + b.high) / 2))
    .filter((t) => t.status === "fits");
  const five = grid(j)
    .filter((t) => t.status === "fits")
    .map((t) => t.x);
  return {
    five,
    choices,
    found: found.map((r) => ({
      x: r.x,
      drop: r.f.drop.length,
      bridge: r.f.link.length,
      outlet: r.f.outlet.length,
      roll: r.pose?.roll,
      turn: r.pose?.turn,
      error: r.error,
    })),
  };
}
const results = controls.map(({ terminal, id }) => ({
  id,
  ...recover(terminal),
}));
console.log(
  JSON.stringify(
    {
      total: results.length,
      five: results.filter((r) => r.five.length).length,
      continuous: results.filter((r) => r.found.length).length,
      maxReplay: Math.max(
        ...results.flatMap((r) => r.found.map((x) => x.error ?? Infinity)),
      ),
      misses: results.filter((r) => !r.found.length).map((t) => t.id),
      example: recover(fixed),
    },
    null,
    2,
  ),
);

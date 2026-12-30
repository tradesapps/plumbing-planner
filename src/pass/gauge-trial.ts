import { initial } from "./plumb";
import { receiverFromJob } from "./receiver";
import { exampleWall, readWall } from "./vent";
import {
  reverse,
  reverseInput,
  reverseExample,
  nearTurn,
  checkReverse,
} from "./reverse";
import { elbows, riser, riserPacket, type Riser } from "./riser";
import { capacity, gauge, uncertainty, type Reading } from "./gauge";

export const readings = [
  { title: "On axis", x: 0, z: 0, drift: 0 },
  { title: "Offset", x: 0, z: -1 / 16, drift: 0 },
  { title: "Skew", x: 0, z: 0, drift: 1 / 4 },
  { title: "Contact", x: 0, z: -1 / 8, drift: 0 },
];
export function observation(x: number, z: number, drift: number): Reading {
  return {
    bottom: { x: x - drift / 2, z },
    top: { x: x + drift / 2, z },
    diameter: 2.125,
  };
}
export function gaugeTrial(
  data?: { job: Record<string, unknown> },
  roll = 39,
  source: "print" | "table" = "table",
) {
  const r = data ? receiverFromJob(data) : reverseExample();
  const job = data?.job;
  const low = reverseInput(r, job ? readWall(job) : exampleWall, job);
  const deck = job
    ? Number(job.subfloorLayerIn) * Number(job.subfloorLayers)
    : 0.75;
  const required = job
    ? Number(
        (job.constraints as Record<string, unknown>)?.trapBottomClearanceIn ??
          0,
      )
    : 0;
  if (
    job &&
    (!(
      deck > 0 &&
      deck <= 6 &&
      required >= 0 &&
      required < r.section.joistDepth
    ) ||
      job.material !== "ABS" ||
      Number(job.drainSize) !== 3)
  )
    throw Error("Check the ABS job");
  const h = reverse(
    r,
    { ...initial, side: -1, pitch: 0.25, deck, required, source },
    low,
    { ...nearTurn, roll },
  );
  const start = checkReverse(h, "angled", 6);
  const found = elbows(h)
    .map((e) => riser(start, e, false))
    .find((q) => q.pass);
  if (!found) throw Error("No supported upright at this roll");
  return found;
}

export function gaugePacket(t: Riser, m: Reading, error: number) {
  return {
    route: riserPacket(t),
    scope:
      "Opening comparison only. The route uses the ideal reference opening. Recheck both faces before using it.",
    reading: m,
    error,
    observed: gauge(t, m),
    worst: uncertainty(t, m, error),
    limits: capacity(t, m),
  };
}

import {
  reverse,
  reverseInput,
  reverseExample,
  nearTurn,
  checkReverse,
  type InletMode,
} from "./reverse";
import { initial } from "./plumb";
import { readWall, exampleWall } from "./vent";
import { receiverFromJob } from "./receiver";
import { elbows, riser, riserPacket, singleRoll } from "./riser";
import type { Dimensions } from "./fall-budget";
export const gradeAngle = (Math.atan(1 / 48) * 180) / Math.PI;
export type Site = ReturnType<typeof directSite>;
export function directSite(data?: { job: Record<string, unknown> }) {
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
  return { r, low, deck, required };
}
export type Mount = InletMode | "square";
export function direct(
  site: Site,
  mount: Mount,
  source: Dimensions = "table",
  sign: 1 | -1 = 1,
  hole = 2.5,
  fraction = initial.fraction,
) {
  const { r, low, deck, required } = site;
  const h = reverse(
    r,
    {
      ...initial,
      side: -1,
      pitch: 0.25,
      source,
      deck,
      required,
      hole,
      fraction,
    },
    low,
    { ...nearTurn, roll: sign * singleRoll(45) },
    undefined,
    mount === "square" ? "inclined" : mount,
  );
  const start = checkReverse(h, "angled", 6);
  const e = elbows(h).find((q) => q.name === "321");
  if (!e) throw Error("The single 45° turn does not match");
  const t = riser(start, e, false);
  const compatible = mount !== "square";
  const pass = t.pass && compatible;
  const shift = mount === "inclined" ? deck / 48 : 0;
  const miss = mount === "square" ? gradeAngle : 0;
  return {
    mount,
    t,
    h,
    pass,
    shift,
    miss,
    compatible,
    turn: mount === "pitched" ? 90 - gradeAngle : 90,
    offVertical: mount === "inclined" ? gradeAngle : 0,
  };
}
export function directPacket(a: ReturnType<typeof direct>) {
  if (!a.pass) throw Error("This choice does not connect");
  return {
    ...riserPacket(a.t),
    scope:
      "Hypothetical rigid port directions, open vent terminal, new tilted plate hole. Check manufacturer's ports, permissions, actual deck opening and all fitting profiles.",
    mount: a.mount,
    turn: a.turn,
    offVertical: a.offVertical,
    deckShift: a.shift,
  };
}

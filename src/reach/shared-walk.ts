import doc from "../../examples/shared-connector.json";
import { read } from "./session";
import { sharedConnector } from "./shared-connector";
import { cutRegion } from "./two-covered";
import { placeOutlet, type PlaceOutlet } from "./outlet-proposal";
import { heldCuts } from "./held-cuts";
export const limits = doc.commands[0];
export function sharedWalk(short: boolean, step: number) {
  if (typeof short !== "boolean" || ![0, 1, 2].includes(step))
    throw Error("Choose a cut and an accepted step.");
  const start = read(JSON.stringify(doc.start));
  const { ends, errors } = limits;
  const both = sharedConnector(start, ends, limits, errors);
  if (!both.plan || !both.span) throw Error("Check shared example.");
  const [a, b] = ends;
  const first = cutRegion(start, a.point, { ...limits, axis: a.axis }, errors);
  if (!first.span) throw Error(first.failure);
  const commands: PlaceOutlet[] = short
    ? [{ ...first.preview(4.5, 5.8125).cmd, pin: "pipe" }]
    : both.plan.replay.commands;
  const pinned = placeOutlet(start, commands[0]);
  const final = commands[1] ? placeOutlet(pinned, commands[1]) : null;
  const second = heldCuts(pinned, b.point, { ...limits, axis: b.axis }, errors);
  if (!!final !== !!second.choice || (step === 2 && !final))
    throw Error("No B with this pin.");
  const accepted = step === 2 ? final! : step === 1 ? pinned : start;
  return {
    both,
    pinned,
    final,
    accepted,
    connector: short ? 4.5 : both.plan.connector,
    steps: { start, commands: commands.slice(0, step) },
  };
}

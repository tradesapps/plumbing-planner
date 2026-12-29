import { sharedAllowance } from "./shared-allowance";
import { sharedTravel } from "./shared-travel";
import twin from "../../examples/shared-pieces.json";
import { sharedPieces } from "./shared-pieces";
import { build } from "./model";
import doc from "../../examples/shared-connector.json";
import { read } from "./session";
import { sharedConnector } from "./shared-connector";
import { cutRegion } from "./two-covered";
import { placeOutlet, type PlaceOutlet } from "./outlet-proposal";
import { heldCuts } from "./held-cuts";
export const limits = doc.commands[0];
export type Scenario = "change" | "reuse" | "tight" | "move";
export const rollOptions = [16, 32, 64, 128, null];
export function sharedWalk(
  short: boolean,
  step: number,
  scenario: Scenario = "change",
  shift = 0,
  edge = 0,
  grid: number | null | undefined = undefined,
  compare = false,
) {
  if (
    !Number.isInteger(shift) ||
    (edge !== 0 &&
      (scenario !== "move" || ![16, 32, 64, 128].includes(edge))) ||
    shift < -45 ||
    shift > 60 ||
    (shift !== 0 && scenario !== "move") ||
    !["change", "reuse", "tight", "move"].includes(scenario) ||
    (short && scenario !== "change")
  )
    throw Error("Choose a compatible example.");
  if (typeof short !== "boolean" || ![0, 1, 2].includes(step))
    throw Error("Choose a cut and an accepted step.");
  const start = read(JSON.stringify(doc.start));
  const { errors } = limits;
  const ends = structuredClone(
    scenario === "change" ? limits.ends : twin.commands[0].ends,
  );
  let actual = shift / 1000;
  let bands: ReturnType<typeof sharedTravel>["grids"] = [];
  if (scenario === "reuse" || scenario === "move") {
    const v = build(start.pose).v.toArray();
    ends[1].point = ends[1].point.map((a, i) => a - 0.03 * v[i]);
    if (scenario === "move") {
      bands = sharedTravel(
        start,
        ends,
        limits,
        errors,
        [-0.045, 0.06],
        actual,
      ).grids;
      if (edge) {
        const row = bands.find((g) => g.denominator === edge);
        if (!row?.complete || !row.nearest || row.nearest.adjust === 0)
          throw Error("Choose a distinct verified boundary.");
        actual = row.nearest.shift;
      }
      ends[1].point = ends[1].point.map((a, i) => a + actual * v[i]);
    }
  }
  const same =
    scenario === "change" ? null : sharedPieces(start, ends, limits, errors);
  if (same && !same.plan && scenario !== "move")
    throw Error("Check roll example.");
  const both = sharedConnector(start, ends, limits, errors);
  if (!both.plan || !both.span) throw Error("Check shared example.");
  // Only the active example is cached. Report a maximum only if the
  // two-command plan and its numerical bracket both succeeded.
  if (grid !== undefined && (!same?.plan || !rollOptions.includes(grid)))
    throw Error("Choose a grid for a common pair.");
  const key = JSON.stringify([start, ends, limits]);
  const rows = () =>
    rollOptions.map((n) => {
      let value = cache.get(n);
      if (!value) {
        value = sharedAllowance(start, ends, limits, errors, n);
        cache.set(n, value);
      }
      return value;
    });
  if (key !== cachedKey) {
    cache.clear();
    cachedKey = key;
  }
  const alternatives =
    same?.plan && (compare || grid !== undefined) ? rows() : [];
  const optimized = alternatives.find((row) => row.denominator === grid);
  if (
    grid !== undefined &&
    (!optimized?.plan || optimized.status === "unresolved")
  )
    throw Error("No verified optimum for this grid.");
  const selected =
    optimized?.plan ??
    (scenario === "move" ? same?.tape?.choice?.witness : null) ??
    same?.plan;
  const [a, b] = ends;
  const first = cutRegion(start, a.point, { ...limits, axis: a.axis }, errors);
  if (!first.span) throw Error(first.failure);
  const commands: PlaceOutlet[] = short
    ? [{ ...first.preview(4.5, 5.8125).cmd, pin: "pipe" }]
    : (selected?.replay.commands ?? both.plan.replay.commands);
  if (edge && (!same?.tape?.choice || same.tape.choice.denominator > edge))
    throw Error("Boundary did not retain its grid.");
  const pinned = placeOutlet(start, commands[0]);
  const final = commands[1] ? placeOutlet(pinned, commands[1]) : null;
  const second = heldCuts(pinned, b.point, { ...limits, axis: b.axis }, errors);
  if (!!final !== !!second.choice || (step === 2 && !final))
    throw Error("No B with this pin.");
  const accepted = step === 2 ? final! : step === 1 ? pinned : start;
  return {
    bands,
    actual,
    both,
    alternatives,
    optimized,
    selected,
    ends,
    same,
    pinned,
    final,
    accepted,
    connector: short ? 4.5 : (selected?.connector ?? both.plan.connector),
    steps: { start, commands: commands.slice(0, step) },
  };
}

let cachedKey = "";
const cache = new Map<number | null, ReturnType<typeof sharedAllowance>>();

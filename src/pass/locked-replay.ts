import { stayLevel, levelPacket } from "./run-stops";
import { locked, lockedPacket, type Setup } from "./locked";
import { ventSite } from "./vent-choice";
import inputs from "../../tests/pass/pins/frozen.ndjson?raw";

type Challenge = { id: string; cut: number; depth: number; drop: number };
export const challenges: Challenge[] = inputs
  .trim()
  .split("\n")
  .map((line) => JSON.parse(line).request);

export function comparePins(id: string) {
  const input = challenges.find((p) => p.id === id);
  if (!input) throw Error("Unknown pin case");
  const { cut, depth } = input;
  const drop = locked({ locks: {}, depth: 1.625, between: false }).full.find(
    (r) => r.index === input.drop,
  )!.pins.drop;
  const { seat, end } = ventSite(1.625).trial(cut, 0).q.row.fixed;
  const holds: Setup = {
    depth,
    between: true,
    locks: { drop, vent: { cut, ends: [seat.toArray(), end.toArray()] } },
  };
  const setups: Setup[] = [
    holds,
    { depth, between: false, locks: { drop } },
    { depth, between: true, locks: { drop } },
  ];
  return setups.map((s) => ({ s, result: locked(s) }));
}

export function comparisonPacket(id: string) {
  const packet = levelPacket(comparePins(id)[0].s);
  return { ...packet, rotation: { ...packet.rotation, caseId: id } };
}

// Compare JSON data after serialization (e.g. omit undefined optional fields).
// Never import scene geometry, labels or verdicts from the file.
function identical(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (
    a === null ||
    b === null ||
    typeof a !== "object" ||
    typeof b !== "object" ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false;
  const pairs = Object.entries(a);
  return (
    pairs.length === Object.keys(b).length &&
    pairs.every(
      ([k, v]) =>
        Object.hasOwn(b, k) && identical(v, (b as Record<string, unknown>)[k]),
    )
  );
}
export function reopenLocked(text: string) {
  if (text.length > 262144) throw Error("File too large");
  const input = JSON.parse(text);
  const { setup, id } = input.selection;
  if (input.rotation) {
    const key = input.rotation.caseId;
    const check = comparisonPacket(key);
    if (!identical(JSON.parse(JSON.stringify(check)), input))
      throw Error("Changed stack");
    const level = stayLevel(comparePins(key)[0].s);
    return {
      s: level.config,
      result: level.result,
      chosen: level.pick,
      level,
      key: key as string,
    };
  }
  if (
    typeof id !== "string" ||
    !Number.isFinite(setup.depth) ||
    typeof setup.between !== "boolean"
  )
    throw Error("Invalid setup");
  const pins = setup.locks;
  if (!pins || typeof pins !== "object" || Array.isArray(pins))
    throw Error("Missing locks");
  const pair = (v: unknown) => {
    if (
      !Array.isArray(v) ||
      v.length !== 2 ||
      v.some(
        (p) => !Array.isArray(p) || p.length !== 3 || !p.every(Number.isFinite),
      )
    )
      throw Error("Bad stop");
    return v as [number[], number[]];
  };
  const s: Setup = { depth: setup.depth, between: setup.between, locks: {} };
  if (setup.pitch !== undefined) {
    if (
      !Number.isFinite(setup.pitch) ||
      setup.pitch < 0.25 ||
      setup.pitch > 0.26
    )
      throw Error("Grade unavailable");
    s.pitch = setup.pitch;
  }
  if (pins.vent)
    s.locks.vent = { cut: pins.vent.cut, ends: pair(pins.vent.ends) };
  if (pins.drop) s.locks.drop = pair(pins.drop);
  const fresh = lockedPacket(s, id);
  if (!identical(JSON.parse(JSON.stringify(fresh)), input))
    throw Error("Layout changed");
  const result = locked(s);
  return {
    s,
    result,
    chosen: result.options.find((r) => r.id === id)!,
    level: undefined,
    key: undefined,
  };
}

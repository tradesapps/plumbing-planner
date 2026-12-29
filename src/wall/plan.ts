import { options, preserve, type Hold, type Result } from "./model";
import type { Vector3 } from "three";

export function snapshot(layout: Result, holds: Hold[]) {
  return {
    schema: "reach-wall-1",
    units: "in",
    up: "Y",
    limits:
      "Nominal geometry only. Undetermined molded pitch, physical body clearance, structural approval and vent use.",
    holds,
    layout,
  };
}
// Accept a saved viewer plan, never arbitrary job edits. Re-solve from
// known inputs rather than trusting a file's calculated cuts or verdict.
export function reopen(data: unknown) {
  const file = data as ReturnType<typeof snapshot>;
  if (file?.schema !== "reach-wall-1" || file.units !== "in" || file.up !== "Y")
    throw Error("Choose a wall viewer JSON export in inches.");
  const c = file.layout?.choice;
  if (!c || !["original", "shallow", "layout"].includes(c.trial))
    throw Error("Unknown framing trial.");
  const match = options(c.trial).find(
    (m) => m.choice.station === c.station && m.choice.grade === c.grade,
  );
  if (
    !match ||
    !Array.isArray(file.holds) ||
    file.holds.length > match.parts.length
  )
    throw Error("This layout is unavailable.");
  function same(a: Vector3, b: Vector3) {
    return (
      a && [a.x, a.y, a.z].every(Number.isFinite) && b.distanceTo(a) < 1e-9
    );
  }
  const seen = new Set<string>();
  const holds = file.holds.map((h) => {
    const p = match.parts.find((v) => v.id === h?.id);
    if (
      !p ||
      seen.has(p.id) ||
      p.size !== h.size ||
      !same(h.a, p.a) ||
      !same(h.z, p.z)
    )
      throw Error("A pin does not match both ends of the saved layout.");
    seen.add(p.id);
    return preserve(p);
  });
  return { choice: match.choice, holds };
}

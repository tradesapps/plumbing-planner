import { type Family, checkFamily } from "./audit";
import { catalog, control } from "./catalog";
import type { Bend } from "./mixed";
const angles: Bend[] = [22.5, 45, 60];
export function coverage(
  y: number,
  source: "print" | "revit324",
  limit = 100000,
  provided?: ReturnType<typeof catalog>,
) {
  const end = { ...control.end, y };
  const rows = provided ?? catalog({ ...control, end, source });
  const sequences: Family[] = [];
  for (const a of angles)
    for (const b of angles) {
      sequences.push([a, b]);
      for (const c of angles) sequences.push([a, b, c]);
    }
  let budget = limit;
  const results = sequences.map((order) => {
    const replay = rows.find(
      (k) =>
        k.s.turns.join() === order.join() &&
        k.s.end.y === y &&
        k.s.source === source &&
        k.s.x === 36,
    );
    const outer = checkFamily(order, source, end, 36, 36, budget);
    budget -= outer.boxes;
    if (outer.status === "excluded" && replay?.best)
      throw Error("Witness contradicts outer test");
    const status = replay?.best ? ("witness" as const) : outer.status;
    return {
      order,
      status,
      boxes: outer.boxes,
      paths: replay?.passes.length ?? 0,
      profiles: replay?.replayed ?? 0,
    };
  });
  const count = (name: string) =>
    results.filter((k) => k.status === name).length;
  return {
    end,
    source,
    results,
    witness: count("witness"),
    excluded: count("excluded"),
    open: count("open"),
    budget: count("budget"),
    boxes: limit - budget,
  };
}

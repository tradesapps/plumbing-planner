import { build, fixedBy, wrap, MAX_GAP } from "./model";
import type { Session } from "./session";

export const maps = {
  roll: "First roll",
  gap: "Gap",
  turn: "Second roll",
  trap: "Trap rotation",
  surface: "Roll × gap",
};
export type Sweep = keyof typeof maps;
export function available(s: Session, key: Sweep) {
  if (key === "trap") return s.pose.trap !== null && !fixedBy(s.locks, "trap");
  return !fixedBy(
    s.locks,
    key === "gap" ? "pipe" : key === "turn" ? "last" : "first",
  );
}
export function choose(s: Session, key: Sweep | "auto") {
  if (key !== "auto" && available(s, key)) return key;
  return (["roll", "gap", "turn"] as const).find((k) => available(s, k));
}
// A slice changes one free coordinate, keeping the others at their current
// values. Two-coordinate sampling uses concentric rings, never a hull.
export function sample(s: Session, key: Sweep | "auto") {
  const p = s.pose;
  const sweep = choose(s, key);
  if (!sweep)
    return {
      rows: [],
      caption:
        s.locks.tail === "free"
          ? "Bends fixed · Compare to adjust outlet"
          : "All parts fixed",
    };
  if (sweep === "surface") {
    const rows = Array.from({ length: MAX_GAP + 1 }, (_, gap) =>
      Array.from({ length: 25 }, (_, j) =>
        build({ ...p, gap, roll: wrap(p.roll + j * 15) }),
      ),
    );
    return { rows, caption: "15° × 1 in samples · Other angles held" };
  }
  if (sweep === "gap")
    return {
      rows: [
        Array.from({ length: MAX_GAP * 2 + 1 }, (_, j) =>
          build({ ...p, gap: j / 2 }),
        ),
      ],
      caption: "Gap 0–12 in · ½ in samples",
    };
  const start = p[sweep] ?? 0;
  return {
    rows: [
      Array.from({ length: 73 }, (_, j) =>
        build({ ...p, [sweep]: wrap(start + j * 5) }),
      ),
    ],
    caption: maps[sweep] + " · 5° samples",
  };
}

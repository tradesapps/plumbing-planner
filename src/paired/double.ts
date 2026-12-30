import { Vector3 } from "three";
import { linkStations } from "./bridge";
import { fromHeld } from "./infer";
import { minGrade } from "../study/site";
import type { Branch, Pin, Side } from "./assembly";
import type { PairSite } from "./search";

export function doubleExample(): Pin {
  return {
    id: "bridge",
    size: 3,
    a: new Vector3(35.43934153528714, -5.738319615318483, 30),
    z: new Vector3(44.66982458536505, -5.9306213455284364, 30),
  };
}

// With the drop and grade fixed, the wye moves linearly along X as
// the connector changes. Measure the coefficient using a 1″ difference.
// This is a proposal. A full independent replay checks the resulting cut.
export function dualCandidates(
  site: PairSite,
  pins: Pin[],
  values: { A: number[]; B: number[] },
  at: (side: Side, grade: number, cut: number, station: number) => Branch,
) {
  const w = linkStations(pins);
  if (!w) return [];
  function sideChoices(k: Side, target: number) {
    const held = fromHeld(k, pins);
    const lean = site.vents?.[k];
    const grades =
      lean != null
        ? [lean]
        : held.length
          ? held
          : [...new Set([...values[k], minGrade])];
    const x = site[k].x;
    return grades.flatMap((g) => {
      if (g < minGrade || g > 0.5) return [];
      const station = (c: number) => at(k, g, c, x).model.centers.J.x;
      const first = station(2),
        slope = station(3) - first;
      if (Math.abs(slope) < 1e-9) return [];
      const cut = 2 + (target - first) / slope,
        limit = k === "A" ? 3.5 : 8;
      return cut >= 1.5 - 1e-10 && cut <= limit + 1e-10
        ? [{ grade: g, cut: Math.min(limit, Math.max(1.5, cut)) }]
        : [];
    });
  }
  const a = sideChoices("A", w.A),
    b = sideChoices("B", w.B);
  return a.flatMap((A) => b.map((B) => ({ A, B })));
}

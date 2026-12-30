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
    const line = dropLine(pins, k);
    if (line === null) return [];
    const x = line?.x ?? site[k].x;
    if (!Number.isFinite(x) || Math.abs(x - site[k].x) > 0.2) return [];
    return grades.flatMap((g) => {
      if (g < minGrade || g > 0.5) return [];
      const station = (c: number) => at(k, g, c, x).model.centers.J.x;
      const first = station(2),
        slope = station(3) - first;
      if (Math.abs(slope) < 1e-9) return [];
      const cut = 2 + (target - first) / slope,
        limit = k === "A" ? 3.5 : 8;
      return cut >= 1.5 - 1e-10 && cut <= limit + 1e-10
        ? [{ x, grade: g, cut: Math.min(limit, Math.max(1.5, cut)) }]
        : [];
    });
  }
  const a = sideChoices("A", w.A),
    b = sideChoices("B", w.B);
  return a.flatMap((A) => b.map((B) => ({ A, B })));
}

// A held drop is a line segment, including its lean. Intersect it with
// the common midplane between the outer faces of deck and plate.
export function dropLine(pins: Pin[], side: Side) {
  const p = pins.find((pin) => pin.id === side + ".drop");
  if (!p) return undefined;
  if (
    p.size !== 2 ||
    p.a.y < 1.5 ||
    p.z.y > -0.75 ||
    Math.abs(p.a.z - p.z.z) > 1e-9 ||
    Math.abs(p.a.z - (side === "A" ? 14 : 46)) > 1e-9
  )
    return null;
  const lean = (p.z.x - p.a.x) / (p.z.y - p.a.y);
  return { x: p.a.x + (0.375 - p.a.y) * lean, lean };
}

export function installedDrop(): Pin {
  return {
    id: "B.drop",
    size: 2,
    a: new Vector3(27.107281521090723, 21.297329174020756, 46),
    z: new Vector3(26.291811731037658, -2.001807684638294, 46),
  };
}

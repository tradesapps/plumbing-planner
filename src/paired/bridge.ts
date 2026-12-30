import type { Pin, Side } from "./assembly";
import { minGrade } from "../study/site";
import { Vector3 } from "three";

// A 601 under the catalog datum used by this assembly. The upstream
// stop and downstream stop are different distances from the center.
// Infer stations only. Full cut replay still enforces the held ends.
export function linkStations(pins: Pin[]) {
  const pipe = pins.find((p) => p.id === "bridge");
  if (!pipe || pipe.size !== 3 || !(pipe.a.x < pipe.z.x)) return null;
  const dx = 48 / Math.sqrt(2305);
  return { A: pipe.a.x - 0.875 * dx, B: pipe.z.x + 4.125 * dx };
}

// For a direct branch, solve the wye equation for the required X of
// the drop at the midplane. This calculation does not read a saved grade.
export function requiredDrop(wye: number, grade: number) {
  const g = grade / 12;
  const advance = 16 * Math.sqrt(2305 / (2303 + 192 * g - 2303 * g * g));
  return wye * (1 + g / 48) + 5.375 * g - (1 + g * g) * advance;
}

export function centeredGrade(wye: number, center: number) {
  // Required X strictly increases on [minGrade,1/2] for in-plan wyes.
  // At an out-of-span center the grade limits are already in the menu.
  if (!(wye >= 0 && wye <= 52)) return null;
  let low = minGrade,
    high = 0.5;
  if (requiredDrop(wye, low) > center || requiredDrop(wye, high) < center)
    return null;
  for (let i = 0; i < 54; i++) {
    const g = (low + high) / 2;
    if (requiredDrop(wye, g) < center) low = g;
    else high = g;
  }
  return (low + high) / 2;
}

export function suggestedGrade(pins: Pin[], side: Side, x: number) {
  const stations = linkStations(pins);
  return stations ? centeredGrade(stations[side], x) : null;
}

export function exampleLink(): Pin {
  return {
    id: "bridge",
    size: 3,
    a: new Vector3(37.488452028381865, -5.781009417257956, 30),
    z: new Vector3(42.32120689012804, -5.881691810211001, 30),
  };
}

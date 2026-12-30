import { Vector3 } from "three";
import { fromHeld } from "./infer";
import { sides, type Pin, type Assembly } from "./assembly";
import type { Trial } from "./trial";
import { title } from "./panel";

// One pipe from the fixed-vent example. No grades, wye centers, neighbor
// cut lengths or other assembly state accompany the two endpoints.
export function exampleConnector(): Pin {
  return {
    id: "B.middle",
    size: 2,
    a: new Vector3(35.18870748757642, -5.555008894059769, 38.48589791729356),
    z: new Vector3(39.24922527903352, -5.681900075594262, 38.48627647930622),
  };
}

export function pinEvidence(t: Trial, r?: Assembly) {
  const { pins, policy, site } = t.s;
  if (!pins.length) return "";
  const results = pins.map((pin) => {
    const q = r?.cuts[pin.id];
    const error = q
      ? Math.max(q.a.distanceTo(pin.a), q.z.distanceTo(pin.z))
      : null;
    return { pin, error };
  });
  const describe = sides.flatMap((side) => {
    const grades = fromHeld(side, pins);
    if (!grades.length) return [];
    const lean = site.vents?.[side];
    const values = grades.map((g) => g.toFixed(6)).join(" or ");
    const explanation =
      lean != null
        ? `The vent also fixes ${side} at ${lean}″/ft.`
        : ["combined", "roomier"].includes(policy)
          ? "Search uses the held direction."
          : "Try all three uses this direction in the search.";
    return [
      `<p>${side} arm fall from the pin · <b>${values}″/ft</b>. ${explanation}</p>`,
    ];
  });
  const biggest = Math.max(...results.map((a) => a.error ?? 0));
  const position = (p: Vector3) =>
    [p.x, p.y, p.z].map((v) => v.toFixed(6)).join(" · ");
  return `<div class="pinEvidence"><h2>Held endpoints <small>${r ? (biggest < 1e-9 ? "Movement < 10⁻⁹″" : "Check position") : "No candidate"}</small></h2>
 ${describe.join("")}
 ${r ? `<div class="locate">${results.map(({ pin }) => `<button data-inspect="${pin.id}">View ${title(pin.id)}</button>`).join("")}</div>` : ""}
 <details><summary>Check both ends · XYZ in inches</summary>
 ${results
   .map(
     ({
       pin,
       error,
     }) => `<p><b>${title(pin.id)}</b> · ${pin.a.distanceTo(pin.z).toFixed(5)}″ cut</p>
 <code>${position(pin.a)}<br>${position(pin.z)}</code>
 <p>${error == null ? "Original coordinates retained." : `Maximum movement ${error === 0 ? "0" : error.toExponential(2)}″.`}</p>`,
   )
   .join("")}
 <p>Stored at full precision. Display rounded. An inferred slope proposes a route. Both ends must agree in replay. A measured pipe with rounding error can still need a field check.</p>
 </details></div>`;
}

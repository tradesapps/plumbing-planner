import { radialSection } from "./envelope";
import { RISE, RAD, type Pose } from "./model";

const fmt = (x: number) => Number(x.toFixed(3));
export function sectionView(p: Pose, xyz: number[]) {
  const [a, b, h] = xyz,
    r = Math.hypot(a, b),
    bearing = Math.atan2(b, a);
  const { bottom, top, radii } = radialSection(p, RISE);
  const lo = radialSection(p, top).radii![0],
    hi = radii![1];
  const x = (v: number) => 44 + (270 * (v - lo)) / (hi - lo);
  const y = (z: number) => 12 + (134 * (top - z)) / (top - bottom);
  const left: string[] = [],
    right: string[] = [];
  for (let j = 0; j <= 192; j++) {
    const z = bottom + ((top - bottom) * j) / 192;
    const [u, v] = radialSection(p, z).radii!;
    left.push(x(u) + "," + y(z));
    right.push(x(v) + "," + y(z));
  }
  const at = radialSection(p, h).radii;
  const svg = `<svg viewBox="0 0 330 174" role="img" aria-label="Vertical section of reach before pins. Radius in inches horizontally, height vertically.">
 <rect width="330" height="174" rx="8" fill="#f1f7f7"/>
 <g stroke="#cfdfdf"><path d="M44 12V146H314M44 79H314M179 12V146M314 12V146M44 12H314" fill="none"/></g>
 <polygon points="${[...left, ...right.reverse()].join(" ")}" fill="#9adcd1" stroke="#00746a" stroke-width="1.4"/>
 <g font-size="10" fill="#43616c">
 <text x="39" y="16" text-anchor="end">${fmt(top)}</text><text x="39" y="82" text-anchor="end">${RISE}</text><text x="39" y="148" text-anchor="end">${fmt(bottom)}</text>
 <text x="44" y="163">${fmt(lo)}″</text><text x="179" y="163" text-anchor="middle">Radius from inlet</text><text x="314" y="163" text-anchor="end">${fmt(hi)}″</text>
 </g>
 ${at ? '<path stroke="#055b56" stroke-width="2" d="M' + x(at[0]) + " " + y(h) + " H" + x(at[1]) + '"/>' : ""}
 ${r >= lo && r <= hi && h >= bottom && h <= top ? '<circle r="5.5" fill="#ce530a" stroke="white" stroke-width="2" cx="' + x(r) + '" cy="' + y(h) + '"/>' : ""}
 </svg>`;
  function pick(u: number, v: number) {
    const radius = lo + (hi - lo) * Math.min(1, Math.max(0, (u - 44) / 270));
    const z = top - (top - bottom) * Math.max(0, Math.min(1, (v - 12) / 134));
    return [radius * Math.cos(bearing), radius * Math.sin(bearing), z];
  }
  return { svg, pick, bearing: bearing / RAD, radius: r, at };
}

// The dial is a joint coordinate viewed face on, not a world XY projection.
export function turnDial(turn: number, radius: number, accepted: number) {
  function at(degrees: number, r = 59) {
    return [89 + r * Math.sin(degrees * RAD), 86 - r * Math.cos(degrees * RAD)];
  }
  const [x, y] = at(turn),
    [a, b] = at(accepted);
  const marks = Array.from(
    { length: 24 },
    (_, i) =>
      '<path d="M' +
      at(i * 15, i % 3 ? 54 : 49).join(" ") +
      "L" +
      at(i * 15).join(" ") +
      '"/>',
  ).join("");
  const svg = `<svg viewBox="0 0 330 174" role="img" aria-label="Second roll dial. Top is zero, clockwise positive.">
  <rect width="330" height="174" rx="8" fill="#f1f7f7"/>
  <circle cx="89" cy="86" r="59" fill="white" stroke="#00746a" stroke-width="2.5"/>
  <g stroke="#70b8b0">${marks}</g>
  <g fill="#43616c" font-size="10" text-anchor="middle"><text x="89" y="18">0°</text><text x="165" y="89">90°</text><text x="89" y="163">180°</text><text x="14" y="89">−90°</text></g>
  <circle cx="${a}" cy="${b}" r="7" fill="white" stroke="#485c70" stroke-width="2"/>
  <path d="M89 86L${x} ${y}" stroke="#ce530a" stroke-width="2"/>
  <circle cx="${x}" cy="${y}" r="5" fill="#ce530a" stroke="white"/>
  <g fill="#1c3442"><text x="190" y="48" font-weight="600" font-size="13">Second roll</text>
  <text x="190" y="75" fill="#006f68" font-size="22" font-weight="600">${fmt(turn)}°</text>
  <text x="190" y="103" font-size="12">Radius ${fmt(radius)}″</text>
  <text x="190" y="126" font-size="11">Saved ${fmt(accepted)}°</text></g></svg>`;
  return {
    svg,
    pick(u: number, v: number) {
      const r = Math.hypot(u - 89, v - 86);
      return r < 5 || r > 82 ? null : Math.atan2(u - 89, 86 - v) / RAD;
    },
  };
}

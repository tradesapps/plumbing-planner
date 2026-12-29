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

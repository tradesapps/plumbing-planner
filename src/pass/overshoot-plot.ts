import type { DropB } from "./drop-b";
import { dropWall } from "./drop-b";
import { port } from "./tandem";

// A plan of the virtual corners. Same scale on both axes, +Z to the right.
export function overshootPlot(d: DropB) {
  const [a, b] = d.centers,
    e = d.centers.at(-1)!;
  const low = Math.min(a.x, e.x),
    high = Math.max(a.x, e.x);
  const extra = Math.max(low - b.x, b.x - high);
  const x = (z: number) => 16 + (z - dropWall.z) * 14;
  const y = (v: number) => 61 - (v - port.x) * 14;
  const path = d.centers.map((p) => x(p.z) + "," + y(p.x)).join(" ");
  const value = extra.toFixed(3) + "″";
  return `<figure class="pathPlan">
 <figcaption>Plan · bend centers <b>${value} beyond</b></figcaption>
 <svg viewBox="0 0 300 124" role="img" aria-label="Sideways detour ${value} outside the two terminal lines">
 <rect x="16" y="${y(high)}" width="268" height="${y(low) - y(high)}" fill="#bce0d8"/>
 <path d="M16 ${y(low)} H284 M16 ${y(high)} H284" stroke="#4d857d" stroke-dasharray="3 3"/>
 <path d="M${x(d.centers.at(-2)!.z) + 6} ${y(b.x)} H258 M245 ${y(b.x)} V${y(b.x > high ? high : low)}" fill="none" stroke="#ac5717"/>
 <polyline points="${path} 284,${y(port.x)}" stroke="#123d49" stroke-width="4" stroke-linejoin="round" fill="none"/>
 ${d.centers.map((p) => `<circle cx="${x(p.z)}" cy="${y(p.x)}" r="5" stroke="#123d49" stroke-width="2" fill="#ffbf52"/>`).join("")}
 <g fill="#3e575f" font-size="12"><text x="12" y="16">Drop</text><text x="284" y="16" text-anchor="end">Feed →</text><text x="284" y="117" text-anchor="end">${d.shift ? Math.abs(port.x - d.inlet.x).toFixed(5) + "″" : "⅜″"} between axes</text></g>
 </svg></figure>`;
}

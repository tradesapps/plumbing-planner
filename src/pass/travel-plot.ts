import type { DropB } from "./drop-b";
import { shiftWindow } from "./shift-b";
import { port } from "./tandem";
const w = shiftWindow(0.75 - port.y);
const x = (v: number) => 150 + v * 1024;
export function travelPlot(d: DropB) {
  const a = x(w.min),
    b = x(w.max),
    pos = x(d.shift),
    three = d.parts.length === 3;
  return `<figure class="pathPlan">
 <figcaption>Inlet travel · X <b>${d.shift === 0 ? "Centered" : Math.abs(d.shift) + "″ " + (three ? "left" : "right")}</b></figcaption>
 <svg viewBox="0 0 300 80" role="img" aria-label="Pipe has one eighth inch of travel each way. The inner half keeps one sixteenth inch of extra clearance.">
 <rect x="22" y="27" width="256" height="16" rx="5" fill="#f1d4ae"/>
 <rect x="86" y="27" width="128" height="16" fill="#cae0df"/>
 <path d="M150 16 V52" stroke="#426367" stroke-dasharray="3 2"/>
 ${three ? `<rect x="${a}" y="23" width="${b - a}" height="24" rx="3" fill="#007966"/>` : ""}
 <path d="M${pos} 14 v40" stroke="#162e39" stroke-width="2"/>
 <circle cx="${pos}" cy="35" r="5" fill="white" stroke="#162e39" stroke-width="2"/>
 <g font-size="12" fill="#29454d" text-anchor="middle"><text x="22" y="69">−⅛″</text><text x="86" y="69">−1/16″</text><text x="150" y="69">0</text><text x="214" y="69">+1/16″</text><text x="278" y="69">+⅛″</text></g>
 </svg>
 ${three ? "Green shows 0.02839″–0.05799″ left for grade and deck clearance. " : ""}Amber consumes the extra 1/16″ reserve.
 </figure>
 <p>${+d.boreGap.toFixed(6)}″ to the hole edge · ${+d.allowanceGap.toFixed(6)}″ beyond reserve. Same 2⅝″ opening. ${d.shift ? "Only for an unglued inlet." : "Inlet held on center."}</p>`;
}

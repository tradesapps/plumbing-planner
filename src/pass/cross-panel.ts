import type { CrossingB } from "./cross-b";
export const crossingTitle = (x: CrossingB) =>
  x.pass
    ? "Both pipes clear in this model"
    : x.edge < 0
      ? "Outside stud limit"
      : x.extra === 0
        ? "Too shallow for separate pipes"
        : x.clearance < 0
          ? "Pipe crosses the vent"
          : "Fitting envelope outside wall";
const fmt = (n: number) => +Math.abs(n).toFixed(4) + "″";
export function crossingPanel(t: CrossingB) {
  const center = t.bay.at(t.start.x + t.side);
  const y = center.y,
    pos = (z: number) => 99 + z * 30;
  const vent = pos(center.z),
    b = pos(t.start.z + t.offset);
  if (t.tape) return tapePanel(t);
  return `<figure class="pathPlan">
 <figcaption>At the crossing <b>${fmt(y)} high</b></figcaption>
 <svg viewBox="0 0 300 136" role="img" aria-label="Depth at the crossing with B and the shower vent one behind the other">
 <rect x="${pos(-t.extra)}" y="22" width="${t.extra * 30}" height="78" fill="#e4eef1"/>
 <rect x="99" y="22" width="105" height="78" fill="#f6ebd8"/>
 <path d="M99 15 V108 M204 15 V108" stroke="#945c31" stroke-dasharray="4 2"/>
 <path d="M${pos(-t.extra)} 15 V108" stroke="#123d49" stroke-width="2"/>
 <circle cx="${vent}" cy="61" r="28.5" fill="#128474" fill-opacity=".85" stroke="#124a46"/>
 <circle cx="${b}" cy="61" r="35.625" fill="${t.clearance < 0 ? "#ce4d31" : "#eaa436"}" fill-opacity=".76" stroke="#874f23"/>
 <g text-anchor="middle" font-size="12" fill="#264353"><text x="${b}" y="65" font-weight="700">B</text>
 <text x="${vent}" y="15">Vent</text>
 <text x="152" y="126">3½″ wall</text>
 ${t.extra ? `<text x="${pos(-t.extra / 2)}" y="126">+${fmt(t.extra)}</text>` : ""}
 <text x="252" y="64">Front →</text></g>
 </svg>
 Pipe diameters along depth. Exact gap uses both axes.</figure>
 <strong>${crossingTitle(t)}</strong>
 <p>${fmt(t.clearance)} ${t.clearance < 0 ? "pipe overlap" : "between pipes"} · ${fmt(t.wall)} ${t.wall < 0 ? "outside wall" : "wall margin"}.</p>
 ${t.limit ? rollNotes(t) : `<p>${t.pass ? "Four 22½° bends return B to its original line. Check space behind this bay and the actual fittings." : t.extra === 0 ? "Try adding 2″ behind this bay. No hole moves." : "Compare a 2″ offset with 2″ of extra depth."}</p>`}`;
}

function rollNotes(t: CrossingB) {
  const a = t.limit!;
  const degrees = (Math.atan2(t.side, -t.offset) * 180) / Math.PI;
  return `<p>${degrees.toFixed(2)}° from straight back · ${fmt(t.side)} right · ${fmt(t.offset)} back.</p>
 <p>${t.pass ? `${fmt(t.edge)} to stud. ${t.edge < 1 / 16 ? "Less than 1/16″ extra. Check actual parts." : "Over 1/16″ at this crossing."}` : `Needs at least ${fmt(-a.room)} more depth ${a.turned ? "with these corner envelopes." : "at fixed X. Try rolling at this same depth."}`}</p>`;
}

function tapePanel(t: CrossingB) {
  const a = t.tape!;
  const mid = (a.min + a.max) / 2;
  const x = (v: number) => 150 + (v - mid) * 128;
  const width = x(a.max) - x(a.min);
  const first = Math.ceil((mid - 1) * 2);
  const closest = Math.min(t.clearance, t.wall, t.edge);
  const name =
    t.edge === closest ? "stud" : t.wall === closest ? "rear plane" : "vent";
  return `<figure class="pathPlan">
 <figcaption>Roll range <b>${a.open ? a.min.toFixed(3) + "°–" + a.max.toFixed(3) + "°" : "No common angle"}</b></figcaption>
 <svg viewBox="0 0 300 74" role="img" aria-label="Half degree ticks, selected roll and continuous interval">
 <rect x="22" y="21" width="256" height="16" rx="4" fill="#f4ddca"/>
 ${a.open ? `<rect x="${x(a.min)}" y="21" width="${width}" height="16" fill="#139171"/>` : ""}
 ${Array.from({ length: 4 }, (_, i) => {
   const angle = (first + i) / 2;
   return `<path d="M${x(angle)} 37 v9" stroke="#123d49"/><text x="${x(angle)}" y="62" text-anchor="middle" font-size="12" fill="#36515a">${angle}°</text>`;
 }).join("")}
 <path d="M${x(a.angle)} 10 v34" stroke="#123d49" stroke-width="2"/>
 <circle cx="${x(a.angle)}" cy="29" r="4" fill="white" stroke="#123d49"/>
 </svg>
 ${a.angle.toFixed(4)}° · ${a.open ? "Green keeps all three limits." : "Change both cuts to continue."}</figure>
 <strong>${crossingTitle(t)}</strong>
 <p>${fmt(closest)} ${closest < 0 ? "short at" : "to"} the ${name}. ${t.pass ? "Small modeled margin." : a.open ? "Keep the cuts and try the continuous angle." : "No fit in this offset family."}</p>
 <p>Upright ends trimmed to fit. Both stops fixed. Check the actual parts.</p>`;
}

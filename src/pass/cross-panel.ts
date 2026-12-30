import type { CrossingB } from "./cross-b";
export const crossingTitle = (x: CrossingB) =>
  x.pass
    ? "Both pipes clear in this model"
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

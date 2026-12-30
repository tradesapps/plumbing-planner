import type { DropB } from "./drop-b";
const options = {
  forward: { shift: 0, forward: 1 / 32 },
  across: { shift: 1 / 32, forward: 0 },
  both: { shift: 1 / 32, forward: 1 / 32 },
  center: { shift: 0, forward: 0 },
  edge: { shift: 0.00091, forward: 0.00461, roll: 0.282 },
  inside: { shift: 0, forward: 0.0045, roll: 0.282 },
};
export function diskChoice(key: string) {
  if (!Object.hasOwn(options, key)) throw Error("Unknown inlet position");
  return { bends: 5 as const, ...options[key as keyof typeof options] };
}
// For fixed rolls, X changes only the length of leg three. Its extra
// depth cost per inch relative to the receiver is -uy - uz/48.
export function diskPlot(d: DropB) {
  const u = d.check.axes[3],
    scale = 560;
  const slope = (-48 * u.y - u.z) / u.x;
  const deck = (x: number) =>
    d.forward - 48 * d.check.deckGap - slope * (x - d.shift);
  const wall = d.shift + u.x * (d.centers[2].distanceTo(d.centers[3]) - 3.75);
  const x = (v: number) => 90 + scale * v,
    y = (v: number) => 81 - scale * v;
  const val = (v: number) => +v.toFixed(6);
  return `<figure class="pathPlan">
 <figcaption>Inlet center · plan <b>${val(d.radius)}″ moved</b></figcaption>
 <svg viewBox="0 0 300 167" role="img" aria-label="Fixed opening. Forward is up. Green passes two necessary checks for this roll.">
 <defs>
 <clipPath id="bore"><circle cx="90" cy="81" r="70"/></clipPath>
 <clipPath id="limit"><rect x="0" y="0" width="${x(wall)}" height="167"/></clipPath>
 </defs>
 <circle cx="90" cy="81" r="70" fill="#f8e8cb"/>
 <g clip-path="url(#bore)">
 <g clip-path="url(#limit)"><path d="M20 0 H160 V${y(deck(0.125))} L20 ${y(deck(-0.125))} Z" fill="#a3ddcb"/></g>
 <path d="M20 ${y(deck(-0.125))} L160 ${y(deck(0.125))}" stroke="#a14a22" stroke-width="1.6"/>
 <path d="M${x(wall)} 0 V160" stroke="#7051a5" stroke-width="1.6"/>
 <path d="M20 81 H160 M90 11 V151" stroke="#36515a" stroke-opacity=".5" stroke-dasharray="2 3"/>
 </g>
 <circle cx="90" cy="81" r="35" fill="none" stroke="#205663" stroke-dasharray="5 3"/>
 <circle cx="90" cy="81" r="70" fill="none" stroke="#205663"/>
 <path d="M90 81 L${x(d.shift)} ${y(d.forward)}" stroke="#123d49" stroke-width="2"/>
 <circle cx="${x(d.shift)}" cy="${y(d.forward)}" r="4" fill="#102f3e" stroke="white" stroke-width="1.5"/>
 <g fill="#29454d" font-size="12">
 <text x="176" y="29">↑ Forward · Z</text><text x="176" y="48">→ Right · X</text>
 <text x="176" y="77" fill="#963d17">Above deck line</text>
 <text x="176" y="96" fill="#604393">Left of hub limit</text>
 <text x="176" y="124">Dashed ring</text><text x="176" y="141">keeps 1/16″ extra</text></g>
 </svg>
 Green meets both limits for this roll. Only the dot has the full assembly check.</figure>
 <p>X +${val(d.shift)}″ · Z +${val(d.forward)}″ · second roll ${val(d.plan.rolls[1])}°. Same hole, ${val(d.allowanceGap)}″ beyond reserve.</p>`;
}

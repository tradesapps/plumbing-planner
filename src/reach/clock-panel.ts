import { drawWrap, wrapPanel } from "./wrap-panel";
import { clocking, type Elbow } from "./clocking";
import type { Session } from "./session";
import { RAD } from "./model";

export const clockPanel = `
<details class="block" id="clockPanel">
 <summary>Elbow marks · look downstream</summary>
 <div class="row presets"><button id="clockFirst">1 · First</button><button id="clockLast">2 · Second</button></div>
 <div id="clockInfo" role="status"></div>
 <small id="clockHelp"></small>
 ${wrapPanel}
</details>`;

function dial(angle: number) {
  const rad = angle * RAD;
  const x = 78 + 58 * Math.sin(rad),
    y = 78 - 58 * Math.cos(rad);
  return `<svg viewBox="0 0 156 156" role="img" aria-label="View downstream with zero at twelve o’clock">
 <circle cx="78" cy="78" r="64" fill="white" stroke="#c8dada"/>
 ${Array.from({ length: 36 }, (_, i) => `<path transform="rotate(${10 * i} 78 78)" d="M78 15 v${i % 3 === 0 ? 9 : 4}" stroke="#769099" stroke-width="${i % 3 === 0 ? 2 : 1}"/>`).join("")}
 <path d="M78 78 V15" stroke="#187cb2" stroke-width="3" stroke-dasharray="5 3"/>
 <text x="78" y="11" text-anchor="middle" font-size="12" fill="#176a99">0°</text>
 <path d="M78 20 A58 58 0 0 ${angle < 0 ? 0 : 1} ${x} ${y}" stroke="#dc6615" stroke-width="4" fill="none"/>
 <g transform="rotate(${angle} 78 78)" fill="#b64409"><path d="M75.7 78 V35 H71 L78 20 L85 35 H80.3 V78 Z"/><circle cx="78" cy="78" r="5"/></g>
 </svg>`;
}
export function drawClock(s: Session, part: Elbow, source: string) {
  const c = clocking(s, part);
  const el = (id: string) => document.getElementById(id)!;
  el("clockFirst").setAttribute("aria-pressed", String(part === "first"));
  el("clockLast").setAttribute("aria-pressed", String(part === "last"));
  const held = c.holder
    ? c.holder === part
      ? c.state === "pin"
        ? "Pinned"
        : "Installed"
      : "Held by " +
        (
          {
            pipe: "connector",
            last: "second elbow",
            tail: "outlet pipe",
          } as Record<string, string>
        )[c.holder]
    : "Free";
  el("clockInfo").innerHTML =
    dial(c.clockwise) +
    `<div><small>${source} · ${held}</small><strong>${c.turn}</strong>
 <span>Model roll ${Number(c.roll.toFixed(6))}°</span></div>`;
  el("clockHelp").textContent =
    "Look along flow. Put the blue zero at 12 o’clock. Orange points toward the bend. " +
    (part === "first"
      ? "Zero is " + c.reference.toLowerCase().replace("+x", "+X") + "."
      : "Zero is the direction that returns the outlet parallel to the first inlet. Mark that plane on the connector before turning.");
  drawWrap(s, part);
  return c;
}

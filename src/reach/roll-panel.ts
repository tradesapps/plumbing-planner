import { markedPanel } from "./marked-panel";
import { pairPanel } from "./pair-panel";
import { rollRoom } from "./roll-room";
import type { Session } from "./session";
import type { Part } from "./model";

export const rollPanel = `
 <details class="block" id="rollRoom"><summary id="rollSummary">Roll allowance</summary>
 <p>Limits apply to the current pose, or to the remembered target while aiming.</p>
 <div class="row"><label for="pointLimit">Outlet shift (in)</label><input id="pointLimit" type="number" value="0.0625" min="0" step="any"></div>
 <div class="row"><label for="dirLimit">Direction change (°)</label><input id="dirLimit" type="number" value="1" min="0" max="180" step="any"></div>
 <div id="aimTool" hidden>
  <button id="aimStart" aria-pressed="false">Aim at remembered end</button>
  <div id="aimTrial" hidden>
    <div class="row presets"><button id="singleJoint">One joint</button><button id="bothJoints">Map both rolls</button><button id="cutMode">Cuts + rolls</button></div>
    ${markedPanel}
    ${pairPanel}
    <label id="aimLabel" for="aimChoice">Move one joint · accepted cuts held</label>
    <select id="aimChoice"></select>
    <div id="aimControls">
     <div class="row"><label for="aimAngle">Trial angle (°)</label><input type="number" id="aimAngle" step="any"></div>
     <input id="aimSlider" type="range" step="any" aria-label="Trial angle within the selected interval">
     <div class="row presets"><button id="aimWhole">Whole degree</button><button id="aimBest">Closest point</button></div>
    </div>
    <div id="aimNote" role="status"></div>
    <details id="jointError" hidden><summary>Setting error on both elbows</summary>
     <div class="row"><label for="firstError">First ± (°)</label><input type="number" min="0" max="180" step="any" id="firstError" value="0.1"></div>
     <div class="row"><label for="secondError">Second ± (°)</label><input type="number" min="0" max="180" step="any" id="secondError" value="0.1"></div>
     <div class="row" id="sawRow" hidden><label for="sawError">Each free cut ± (in)</label><input type="number" min="0" step="any" id="sawError" value="0"></div>
     <small id="sawPieces"></small>
     <div id="errorFacts" role="status"></div>
     <div id="sawMargin" hidden><button id="findMargin">Find cut allowance</button>
     <div id="marginText" role="status"></div><button id="tryMargin" hidden></button></div>
     <small>Independent errors around the trial. Held rolls stay fixed. Geometry only.</small>
    </details>
    <button id="aimApply">Apply this angle</button>
  </div>
 </div>
 <div id="allowances" role="status"></div>
 <small>All other angles and cuts stay fixed. Limits cannot be added. Check clearance separately.</small>
 </details>`;

export function drawRoom(
  s: Session,
  preview: boolean,
  labels: Record<Part, string>,
) {
  const el = (id: string) => document.getElementById(id)!;
  el("rollSummary").textContent =
    (preview ? "Preview" : "Accepted") + " · roll allowance";
  if (!(el("rollRoom") as HTMLDetailsElement).open) return;
  const value = (id: string) => (el(id) as HTMLInputElement).valueAsNumber;
  const output = el("allowances");
  output.replaceChildren();
  try {
    const r = rollRoom(s, value("pointLimit"), value("dirLimit"));
    const fmt = (x: number) => Number(x.toFixed(5)).toString();
    for (const j of r.joints) {
      const card = document.createElement("section");
      const row = document.createElement("div");
      row.className = "row";
      const title = document.createElement("strong");
      title.textContent = j.label + " · " + fmt(j.angle) + "°";
      const range = document.createElement("strong");
      const detail = document.createElement("div");
      if (j.range === undefined) {
        range.textContent = "Held";
        detail.textContent =
          labels[j.holder!] + (j.state === "pin" ? " pinned" : " installed");
      } else {
        const tight = r.limiting.includes(j.part);
        card.classList.toggle("limiting", tight);
        range.textContent =
          j.range === 180 ? "Full turn" : "±" + fmt(j.range) + "°";
        detail.textContent =
          (tight ? "Tightest · " : "") +
          (j.binding === "full turn"
            ? "Within both limits"
            : j.binding === "both"
              ? "Both limits"
              : j.binding === "position"
                ? "Position limit"
                : "Direction limit") +
          "\n1° turn moves end " +
          fmt(j.oneDegree.distance) +
          "″ · axis " +
          fmt(j.oneDegree.degrees) +
          "°";
      }
      row.append(title, range);
      card.append(row, detail);
      output.append(card);
    }
  } catch (e) {
    output.textContent = (e as Error).message;
  }
}

import { terminalReport, type TerminalConflict } from "./terminal";
import type { Trial } from "./trial";
import { sides, type Assembly } from "./assembly";

function reason(q: TerminalConflict) {
  switch (q.cause) {
    case "wall":
      return `A vent leaning ${q.lean}″/ft forces the same number for the arm’s fall. It must fall ¼ to ½″/ft.`;
    case "branch":
      return `The arm would fall ${q.lean}″/ft. After the sweep the diagonal would fall less than ¼″/ft. This layout needs at least 0.353617″/ft to six decimals.`;
    case "timber":
      return "The required drop angle cannot clear both faces of the plate and deck, even without the extra allowance.";
    case "allowance":
      return "The drop angle leaves too little diameter for the requested allowance. It may still clear the wood.";
  }
}
export function blockedVent(t: Trial) {
  const q = t.query.terminalConflicts[0];
  if (!q) return "";
  const head =
    q.cause === "allowance"
      ? "Allowance short"
      : q.cause === "timber"
        ? "Drop blocked"
        : "Direction conflict";
  return `<article><small>VENT ${q.side} · STRAIGHT TO TEE</small><strong>${head}</strong>
 <svg viewBox="0 0 378 93" role="img" aria-label="Wall grade range compatible with branch fall and vent direction" fill="#e0f6f2" font-size="12">
 <path d="M31 42 H347" stroke="#466476" stroke-width="9" stroke-linecap="round"/>
 <path d="M${31 + 632 * 0.3536169639189424} 42H347" stroke="#8dddc9" stroke-width="9"/>
 <path d="M${31 + 632 * Math.min(0.5, Math.max(q.lean, 0))} 26v31" stroke="#ffcc81" stroke-width="4"/>
 <text x="31" y="71" text-anchor="middle">0</text><text x="189" y="71" text-anchor="middle">¼</text>
 <text x="255" y="71" text-anchor="middle">0.354</text><text x="347" y="71" text-anchor="middle">½</text>
 <text x="344" y="18" text-anchor="end">Allowed by fall · in/ft</text></svg>
 <p>${reason(q)}</p><p>This excludes the straight vent and square tee combination in this model. A different connection needs a separate check.</p>
 </article>`;
}

export function terminalInputs(t: Trial) {
  const v = t.s.site.vents;
  const chosen = v?.A != null || v?.B != null;
  const mode = chosen
    ? sides
        .map(
          (k) =>
            k +
            " " +
            (v?.[k] == null ? "free" : v[k] === 0 ? "plumb" : v[k] + "″/ft"),
        )
        .join(" · ")
    : "Free directions";
  return `<details id="directions" ${chosen ? "open" : ""}><summary>Vent axes · ${mode}</summary>
 <p>Set the X travel per 12″ up at each vent end. Zero is plumb. A blank leaves the direction free.</p>
 <form class="axisInputs">
 ${sides.map((k) => `<label>${k}<input aria-label="Vent ${k} lean" type="number" min="-4" max="4" step="0.000001" placeholder="Free" value="${v?.[k] ?? ""}" name="${k}"/></label>`).join("")}
 <button class="primary">Solve</button></form>
 <div class="locate"><button data-lean="free">Free both</button><button data-lean="plumb">Plumb A</button><button data-lean="measured">0.39 / 0.42</button></div></details>`;
}

export function terminalOutput(t: Trial, r: Assembly) {
  const report = terminalReport(r, t.s.site.vents);
  const fixed = t.s.site.vents;
  return `<div class="ventReport"><h2>Vent alignment <small>Direct to tee</small></h2>
 <div class="locate">${sides.map((k) => `<button data-axis="${k}">View ${k} · ${report[k].degrees.toFixed(3)}°</button>`).join("")}</div>
 <p>${sides.map((k) => `${k} leans ${report[k].lean.toFixed(5)}″/ft${fixed?.[k] != null ? " as fixed" : ""}.`).join(" ")} A plumb line from each top would miss its lower cut center by ${report.A.plumbMiss.toFixed(4)}″ and ${report.B.plumbMiss.toFixed(4)}″.</p>
 <details><summary>Rigid connections and free ends</summary>
 <p>With a 90° tee, horizontal arm fall sets the vent lean. The amber dashed guide is plumb. Green follows the vent center. No joint play. This test fixes vent points at 72″, with both axes in the wall plane. Vent use and molded angle need confirmation.</p>
 <p>Both fixture stubs have ¼″/ft fall and free directions. Horizontal yaw toward −X is ${Math.abs(report.A.stubYaw).toFixed(4)}° on A and ${Math.abs(report.B.stubYaw).toFixed(4)}° on B. The trap and fixture connection are outside this check.</p>
 </details></div>`;
}

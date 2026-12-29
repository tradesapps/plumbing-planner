import type { Session } from "./session";
import { tape, divisions } from "./tape";

export const tapePanel = `
<details class="block" id="tape">
 <summary id="tapeTitle">Tape marks</summary>
 <div class="row"><label for="tick">Mark spacing</label><select id="tick">${divisions.map((n) => `<option value="${n}" ${n === 16 ? "selected" : ""}>1/${n}″</option>`).join("")}</select></div>
 <label><input id="keepLength" type="checkbox"> Keep connector length exact</label>
 <div id="tapeResult" role="status"></div>
 <small>Comparison only. Angles and socket depths stay fixed. Apply, save and export use nominal cuts. No allowance for kerf or fitting variation.</small>
</details>`;

const measure = (n: number) => n.toFixed(6);
const signed = (n: number) =>
  (Math.abs(n) < 0.0000005 ? "" : n < 0 ? "−" : "+") + measure(Math.abs(n));
export function drawTape(s: Session, preview: boolean) {
  const el = (id: string) => document.getElementById(id)!;
  el("tapeTitle").textContent =
    (preview ? "Preview" : "Accepted") + " · tape marks and outlet shift";
  if (!(el("tape") as HTMLDetailsElement).open) return;
  const keep = el("keepLength") as HTMLInputElement;
  const report = tape(
    s,
    Number((el("tick") as HTMLSelectElement).value),
    keep.checked,
  );
  const { best, nearest } = report;
  const line = (name: string, r: typeof nearest | undefined) => {
    if (!r || !r.valid)
      return `<section class="badMark"><strong>${name}</strong> · outside length limits</section>`;
    return `<section><strong>${name}</strong> · shift ${measure(r.distance)}″<br>
    ΔXYZ ${r.xyz.map(signed).join(" ")}<br>
    <span class="${r.minimum < 0.125 ? "badMark" : ""}">${measure(r.minimum)}″ shortest exposed${r.minimum === 0 ? " · contact" : r.minimum < 0.125 ? " · under ⅛″" : ""}</span></section>`;
  };
  // Labels are fixed by cutPlan. All other cells contain numeric measures.
  el("tapeResult").innerHTML =
    `<table><thead><tr><th>Cut (in)</th><th>Nominal</th><th>Nearest</th><th>Best</th></tr></thead>
 <tbody>${nearest.changes.map((c, j) => `<tr><th>${c.label}${c.held ? " · held" : ""}</th><td>${measure(c.nominal)}</td><td class="${c.allowed ? "" : "badMark"}">${measure(c.cut)}</td><td>${best ? measure(best.changes[j].cut) : "—"}</td></tr>`).join("")}</tbody></table>
 ${line("Nearest marks", nearest)}${line("Best adjacent", best)}
 <small>${report.valid} of ${report.tested} adjacent combinations within length limits. Direction unchanged.</small>`;
}

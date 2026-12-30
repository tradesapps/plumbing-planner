import { sample, modes, type Mode, type Reading } from "./survey";
import { radius } from "./slide";
import type { Trial } from "./trial";

const grade = (n: number) => n.toFixed(6);
const signed = (n: number) => (n > 0 ? "+" : "") + n.toFixed(6) + "″";
export function surveyPanel(t: Trial) {
  const r = t.s.reading,
    q = t.survey;
  if (!r || !q) return "";
  const d = t.s.site.A.diameter;
  const b = q.band;
  const plot = () => {
    if (!b)
      return "<b>Readings disagree with the modeled arm.</b><p>Check the run, drop, units and assumed tee before drawing a conclusion.</p>";
    const spare = (g: number) => radius(d, g);
    const left = spare(b.lo),
      right = spare(b.hi);
    // Both physical and extra-clearance margins decrease with grade.
    const limit = (full: boolean) => {
      if (radius(d, b.lo, full) < 0) return 0;
      if (radius(d, b.hi, full) >= 0) return 1;
      let a = b.lo,
        z = b.hi;
      for (let k = 0; k < 48; k++) {
        const mid = (a + z) / 2;
        if (radius(d, mid, full) >= 0) a = mid;
        else z = mid;
      }
      return (a - b.lo) / (b.hi - b.lo);
    };
    const allowance = limit(true),
      air = limit(false);
    const summary =
      left >= 0 && right < 0
        ? "The allowance changes within this reading."
        : right >= 0
          ? "Full allowance across the band."
          : "Extra allowance short across the band.";
    const physical =
      air === 1
        ? "Pipe clears wood throughout."
        : air === 0
          ? "Wood blocks this drop."
          : "Part of the band enters wood.";
    const x = (g: number) => 20 + (300 * (g - b.lo)) / (b.hi - b.lo || 1);
    return `<svg class="interval" viewBox="0 0 340 90" role="img" aria-label="Centered drop A, least to greatest fall. ${summary} ${physical}" font-size="12" fill="#274555">
 <text x="18" y="14">${grade(b.lo)}″/ft</text><text x="322" y="14" text-anchor="end">${grade(b.hi)}″/ft</text>
 <path d="M20 39h300" stroke="#ba5541" stroke-width="14"/>
 <path d="M20 39h${300 * air}" stroke="#e9b65e" stroke-width="14"/>
 <path d="M20 39h${300 * allowance}" stroke="#008170" stroke-width="14"/>
 ${q.grade === null ? "" : `<path d="M${x(q.grade)} 29v23m-5 -29h10l-5 6z" stroke="#142e3a" fill="#142e3a" stroke-width="2"/>`}
 <text x="18" y="66">${signed(left)}</text><text x="322" y="66" text-anchor="end">${signed(right)}</text>
 <text x="170" y="85" text-anchor="middle">Radial spare · A centered in both holes</text></svg>
 <p><b>${summary}</b> ${physical} Other restrictions still apply.</p>`;
  };
  const fixed =
    t.s.site.vents?.A != null || t.s.pins.some((p) => p.id.startsWith("A."));
  return `<section class="surveyBox">
 <h2>Arm A · tape reading <small>Nearest 1/${1 / r.step}″</small></h2>
 <p>${r.run}″ across · ${r.drop}″ down from a known start</p>
 <div class="segments">${Object.entries(modes)
   .map(
     ([mode, label]) =>
       `<button data-mode="${mode}" aria-pressed="${mode === r.mode}">${label}</button>`,
   )
   .join("")}</div>
 ${plot()}
 ${r.mode === "literal" ? `<p>Testing both numbers as exact. Their ratio gives ${grade(q.literal)}″/ft. The tee also constrains length.</p>` : q.grade !== null ? `<p>${fixed ? "Existing directions and pins take priority. " : ""}Testing ${grade(q.grade)}″/ft · ${q.run.toFixed(5)}″ across, ${q.drop.toFixed(5)}″ down. Confirm before cutting.</p>` : ""}
 <details><summary>Edit readings & assumptions</summary>
 <form id="tape"><div>
 <label>Run (in)<input name="run" type="number" min="1" max="5" step="any" value="${r.run}" required></label>
 <label>Drop (in)<input name="drop" type="number" min="0" max="1" step="any" value="${r.drop}" required></label>
 <label>Mark<select name="step">${[8, 16, 32, 64].map((n) => `<option value="${1 / n}" ${1 / n === r.step ? "selected" : ""}>1/${n}″</option>`).join("")}</select></label></div>
 <p>Use whole marks. Only rounding at the far end is modeled. The start (10, 24, 14), vent point and tee dimensions are assumed exact. These endpoints include hidden socket depth. Low, Middle and High sample the compatible arm slopes. A pin keeps its full coordinates.</p>
 <p role="alert" hidden></p><button class="primary">Check reading</button><button type="button" data-measure="clear">Remove reading</button></form></details>
 </section>`;
}

export function surveyHandler(
  el: HTMLElement,
  t: Trial,
  set: (reading: Reading | undefined) => void,
) {
  const form = el.querySelector<HTMLFormElement>("#tape");
  if (form)
    form.onsubmit = (e) => {
      e.preventDefault();
      const data = new FormData(form);
      try {
        set({
          run: Number(data.get("run")),
          drop: Number(data.get("drop")),
          step: Number(data.get("step")),
          mode: "mid",
        });
      } catch (error) {
        const feedback = form.querySelector<HTMLElement>("[role=alert]")!;
        feedback.hidden = false;
        feedback.textContent =
          (error instanceof Error ? error.message : "Check the reading.") +
          " Previous result retained.";
      }
    };
  el.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach(
    (btn) =>
      (btn.onclick = () =>
        set({ ...t.s.reading!, mode: btn.dataset.mode as Mode })),
  );
  el.querySelectorAll<HTMLButtonElement>("[data-measure]").forEach(
    (btn) =>
      (btn.onclick = () =>
        set(btn.dataset.measure === "clear" ? undefined : sample)),
  );
}

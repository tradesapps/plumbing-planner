import type { BenchResult } from "./bench";
import { format, signed } from "./bench-report";
import { benchScene } from "./bench-scene";
import { fresh } from "./session";
import { View } from "./view";

let viewer: View | undefined;
export function previewBench(r: BenchResult) {
  const { gap, full, reading } = benchScene(r);
  const t = r.record;
  const modal = document.getElementById("benchPreview") as HTMLDialogElement;
  const el = (id: string) => modal.querySelector<HTMLElement>("#" + id)!;
  const control = (id: string) => el(id) as HTMLInputElement;
  if (!modal.hasChildNodes()) {
    modal.innerHTML = `<div class="top3"><div><small id="viewPart"></small><h2 id="viewTitle">Where does the outlet land?</h2></div>
    <button id="exit3" autofocus>Close</button></div>
    <div class="pair3">
      <div class="benchStage">
        <div id="drawing3"></div>
        <div class="tools3"><button id="front3">Front</button><button id="iso3">Iso</button></div>
        <div class="legend3"><span>Orange ring · reading</span><span id="other3"></span></div>
      </div>
      <div class="read3">
        <small id="constant3"></small>
        <div class="switch"><button id="gap3">Using gap</button><button id="full3">Full depth</button></div>
        <label><input id="overlay3" type="checkbox"> Show other pose</label>
        <div id="numbers3" aria-live="polite"></div>
        <div id="shift3"></div>
        <p id="limit3"></p>
        <p class="hint">External geometry only. Both positions use the same cut. No change to your lab or measurements.</p>
      </div>
    </div>`;
    el("exit3").onclick = () => modal.close();
  }
  modal.showModal();
  try {
    const host = el("drawing3");
    const v = (viewer ??= new View(
      host,
      () => {},
      () => {},
    ));
    el("viewPart").textContent =
      (t.source === "example" ? "Simulated" : "My readings") +
      " · " +
      t.model +
      " · " +
      r.angle +
      "°";
    el("constant3").textContent = "Cut held at " + format(t.cut);
    control("full3").disabled = !full;
    const overlay = control("overlay3");
    overlay.disabled = !full || Math.abs(gap.gap - full.gap) < 1e-10;
    overlay.checked = !overlay.disabled;
    const shift = r.faces.toFull;
    el("shift3").innerHTML = shift
      ? `<strong>${format(shift.distance)} between predictions</strong><p>From gap to full depth, offset changes by ${signed(shift.offset)} and advance by ${signed(shift.advance)}.</p>`
      : "<strong>No full-depth pose</strong><p>The two nominal seats exceed the cut by " +
        format(-r.nominalGap) +
        ".</p>";
    el("limit3").textContent = r.conditionCompatible
      ? "Front view shows offset to the right and advance down. Drag to orbit."
      : "Recheck the readings. They disagree with the selected assembly condition.";
    let seated = false;
    function draw(useFull: boolean) {
      seated = useFull && !!full;
      const primary = seated ? full! : gap;
      const alternate = seated ? gap : full;
      const d = seated ? r.fromNominal! : r.fromObservedGap;
      el("gap3").setAttribute("aria-pressed", String(!seated));
      el("full3").setAttribute("aria-pressed", String(seated));
      el("other3").textContent = overlay.checked
        ? "Violet · " + (seated ? "using gap" : "full depth")
        : "";
      el("numbers3").innerHTML =
        `<dl><div><dt>Exposed</dt><dd>${format(primary.gap)}</dd></div>
        <div><dt>Miss to reading</dt><dd>${format(Math.hypot(d.offset, d.advance))}</dd></div></dl>
        <p>Reading minus solid model</p><p>C · Offset <b>${signed(d.offset)}</b></p><p>D · Advance <b>${signed(d.advance)}</b></p>`;
      v.show(
        { ...fresh(), pose: primary },
        reading,
        undefined,
        false,
        "auto",
        undefined,
        undefined,
        alternate && overlay.checked
          ? { pose: alternate, active: 1, whole: true, lastOnly: true }
          : undefined,
      );
    }
    el("front3").onclick = () => v.preset("front");
    el("iso3").onclick = () => v.preset("iso");
    el("gap3").onclick = () => draw(false);
    el("full3").onclick = () => draw(true);
    overlay.onchange = () => draw(seated);
    draw(false);
    v.preset("front");
    modal.scrollTop = 0;
  } catch (e) {
    modal.close();
    throw e;
  }
}

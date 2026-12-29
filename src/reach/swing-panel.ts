import { headingWindow, placeHeading } from "./heading-window";
import { reading, suggest } from "./cut-plot";
import type { LabRequest, Mode } from "./lab-connector";
import type { Session } from "./session";
import { build, fixedBy } from "./model";
import type { Span } from "./segment";

export const swingPanel = `<details id="swing" hidden>
 <summary>Turn only the trap assembly</summary>
 <p id="swingLabel"></p>
 <div id="swingTools">
 <select id="swingMode" aria-label="Connector length treatment"><option value="existing">Measured length</option><option value="new">New cut with saw error</option></select>
 <div class="row"><label for="swingError">Trap ± (°)</label><input type="number" step="any" id="swingError" min="0" max="180" value="0.005"></div>
 <button id="swingSearch">Find trap headings</button>
 <div id="swingReport" role="status"></div>
 <div id="swingFits" hidden>
 <select id="swingSelect" aria-label="Checked heading intervals"></select>
 <div class="row presets"><button id="swingLeft">Low</button><button id="swingMid">Middle</button><button id="swingRight">High</button></div>
 <div class="row"><label for="swingAngle">Heading (°)</label><input type="number" step="any" min="-180" max="180" id="swingAngle"></div>
 <div id="swingCheck" role="status"></div>
 <div class="row presets"><button id="swingApply">Apply</button><button id="swingPin">Apply &amp; pin trap</button></div>
 </div>
 <button id="swingCancel" hidden class="plain">Discard heading</button>
 </div>
</details>`;
const fmt = (x: number) => Number(x.toFixed(8));
const span = ([a, b]: Span) => fmt(a) + "° to " + fmt(b) + "°";
export function swingSummary(x: ReturnType<typeof headingWindow>) {
  const lines = [
    x.tested +
      " cells · " +
      x.intervals.length +
      (x.intervals.length === 1 ? " checked range · " : " checked ranges · ") +
      x.pending.length +
      " unresolved",
  ];
  if (x.gradeMiss) return "Rotating the trap cannot fix this fall.";
  if (x.best === undefined)
    lines.push(
      x.pending.length
        ? "No heading verified yet."
        : "No heading meets these limits with the current rolls and cut.",
    );
  if (x.pending.length)
    lines.push(
      "Unresolved near " +
        x.pending.slice(0, 2).map(span).join(", ") +
        (x.pending.length > 2 ? " …" : ""),
    );
  return lines.join("\n");
}

export function connectSwing(
  current: () => Session,
  get: () => LabRequest,
  begin: () => void,
  paint: () => void,
  accept: (s: Session, pin?: "trap") => void,
) {
  const el = (id: string) => document.getElementById("swing" + id)!;
  const panel = el("") as HTMLDetailsElement;
  const mode = el("Mode") as HTMLSelectElement,
    field = el("Error") as HTMLInputElement,
    angle = el("Angle") as HTMLInputElement,
    options = el("Select") as HTMLSelectElement;
  let base: Session | undefined, trial: Session | undefined;
  const fits = el("Fits"),
    report = el("Report"),
    check = el("Check"),
    cancel = el("Cancel");
  const use = el("Apply") as HTMLButtonElement,
    pin = el("Pin") as HTMLButtonElement;
  function clear() {
    base = trial = undefined;
    cancel.hidden = fits.hidden = true;
    report.textContent = check.textContent = "";
    options.onchange = angle.oninput = pin.onclick = use.onclick = null;
  }
  const discard = () => {
    clear();
    paint();
  };
  field.oninput = mode.onchange = cancel.onclick = discard;
  panel.ontoggle = () => {
    if (!panel.open && base) discard();
  };
  el("Search").onclick = () => {
    begin();
    base = current();
    cancel.hidden = false;
    try {
      const s = base,
        r = get(),
        kind = mode.value as Mode,
        e = field.valueAsNumber;
      const result = headingWindow(s, r, kind, e);
      report.textContent = swingSummary(result);
      if (result.best === undefined || result.held) {
        paint();
        return;
      }
      const list = result.intervals.slice();
      const best = result.best;
      if (!list.some(([a, b]) => a <= best && best <= b))
        list.push([best, best]);
      options.replaceChildren(
        ...list.map(
          (a) =>
            new Option(
              a[0] === a[1] ? "Single fit · " + fmt(a[0]) + "°" : span(a),
            ),
        ),
      );
      fits.hidden = false;
      function place(lock = false) {
        if (
          s !== current() ||
          s !== base ||
          !panel.open ||
          JSON.stringify(get()) !== JSON.stringify(r) ||
          e !== field.valueAsNumber ||
          mode.value !== kind
        )
          throw Error("Repeat the search after changing the assembly.");
        return placeHeading(s, r, kind, e, reading(angle), lock);
      }
      function update() {
        trial = undefined;
        try {
          trial = place();
          check.textContent =
            "Preview · " +
            fmt(trial.pose.trap!) +
            "° · rolls and cuts unchanged.";
        } catch (error) {
          check.textContent = (error as Error).message;
        }
        use.disabled = pin.disabled = !trial;
        paint();
      }
      function select() {
        const [a, b] = list[options.selectedIndex];
        const at = (v: number) => {
          suggest(angle, v);
          update();
        };
        el("Left").onclick = () => at(a);
        el("Right").onclick = () => at(b);
        el("Mid").onclick = () => at((a + b) / 2);
        at((a + b) / 2);
      }
      function commit(lock: boolean) {
        try {
          const next = place(lock);
          clear();
          accept(next, lock ? "trap" : undefined);
        } catch (error) {
          clear();
          report.textContent = (error as Error).message;
          paint();
        }
      }
      options.onchange = select;
      angle.oninput = update;
      pin.onclick = () => commit(true);
      use.onclick = () => commit(false);
      select();
    } catch (error) {
      report.textContent = (error as Error).message;
      paint();
    }
  };
  return {
    clear,
    draw: () => {
      const s = current(),
        p = s.pose,
        held = fixedBy(s.locks, "trap");
      if (base && s !== base) clear();
      panel.hidden = p.trap === null;
      el("Tools").hidden = !!held;
      if (p.trap !== null)
        el("Label").textContent = held
          ? "Trap held at " + fmt(p.trap) + "° by " + held + "."
          : "Start from the accepted " +
            fmt(p.trap) +
            "° trap and " +
            fmt(build(p).cut) +
            "″ cut. Keep both rolls. Uses the limits above and replaces other connector previews.";
      return trial?.pose;
    },
  };
}

import { searchBridge } from "./bridge-search";
import { margins } from "./roll-screen";
import type { checkReverse } from "./reverse";

type Trial = ReturnType<typeof checkReverse>;
const get = (id: string) => document.getElementById(id)!;
const btn = (id: string) => get(id) as HTMLButtonElement;
const fmt = (v: number) => +v.toFixed(5) + "″";
const material = (t: Trial) =>
  t.h.settings.source === "table" ? "Revit" : "Catalog";
export function bridgePanel(apply: (trial: Trial) => void, reset: () => void) {
  let current: Trial | undefined,
    proposal: Trial | undefined,
    minimum = 0,
    locked = false,
    stamp = "";
  function clear() {
    proposal = undefined;
    btn("useBridge").hidden = true;
    get("bridgeNote").textContent = "";
  }
  btn("restoreBridge").onclick = () => {
    if (!locked) reset();
  };
  btn("findBridge").onclick = () => {
    if (locked || !current) return;
    clear();
    const t = current;
    const q = searchBridge(t.h, t.entry, t.behind, minimum);
    const note = get("bridgeNote");
    const suffix = " Checked " + q.visits + " boxes.";
    if (q.hit) {
      proposal = q.hit;
      const trial = q.hit;
      const d = trial.h.bore.distanceTo(t.h.bore);
      const roll = trial.h.choice.roll;
      note.textContent =
        material(t) +
        " · " +
        fmt(trial.lengths[3]) +
        " cut at " +
        roll.toFixed(4) +
        "°. Smallest of five gaps " +
        fmt(margins(trial).min) +
        ". Opening center moves " +
        fmt(d) +
        " and its angle may change.";
      btn("useBridge").hidden = false;
    } else if (q.status === "excluded")
      note.textContent =
        "No cut from 1½″ to 3½″ meets this reserve at any roll with this offset and hole depth.";
    else
      note.textContent =
        (q.status === "budget"
          ? "Search limit reached. "
          : "Remaining angles need more checks. ") +
        "No trial found. Alternatives remain unresolved.";
    note.textContent += suffix;
  };
  btn("useBridge").onclick = () => {
    if (locked || !proposal) return;
    const next = proposal;
    clear();
    apply(next);
  };
  function draw(t: Trial, held: boolean, reserve: number) {
    current = t;
    minimum = reserve;
    locked = held;
    const { h } = t;
    const id = JSON.stringify([
      h.r,
      h.settings,
      h.low,
      h.choice,
      t.entry,
      t.behind,
      held,
      reserve,
    ]);
    if (id !== stamp) {
      clear();
      stamp = id;
    }
    btn("findBridge").disabled = held || h.settings.header;
    btn("restoreBridge").disabled = held;
    btn("restoreBridge").hidden = Math.abs(h.choice.span - 8.4) < 1e-8;
    get("bridgeNow").textContent =
      fmt(t.lengths[3]) +
      " · " +
      material(t) +
      (h.settings.side === 1 ? " toward" : " away");
    get("bridgeContext").textContent = held
      ? "Release the held vent to move this opening."
      : h.settings.header
        ? "The header blocks this family."
        : "Keep this reference and inlet offset. Try cuts from 1½″ to 3½″ and rolls from −45° to +45° at this reserve.";
  }
  return { draw, clear };
}

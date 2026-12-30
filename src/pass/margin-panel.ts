import { bridgePanel } from "./bridge-panel";
import { compareMargin, margins, type MarginKey } from "./roll-screen";
import type { checkReverse } from "./reverse";

type Trial = ReturnType<typeof checkReverse>;
const el = (id: string) => document.getElementById(id)!;
const input = (id: string) => el(id) as HTMLInputElement;
const label: Record<MarginKey, string> = {
  stud: "vent to stud",
  seat: "hole to stud seat",
  edge: "hole to plate edge",
  hub: "tee to deck",
  lip: "first bend to deck",
};
const mark = (n: number) => n.toFixed(4) + "″";
export function marginPanel(apply: (t: Trial) => void, restore: () => void) {
  const bridge = bridgePanel(apply, restore);
  const panel = el("reservePanel") as HTMLDetailsElement;
  let last: Trial | undefined,
    locked = false,
    cache = "",
    rows: ReturnType<typeof compareMargin> = [];
  const draw = (trial: Trial, held: boolean) => {
    last = trial;
    locked = held;
    const reserve = Number(input("reserve").value);
    const { h } = trial;
    bridge.draw(trial, held, reserve);
    const current = margins(trial);
    const short = reserve - current.min;
    const miss = short > 0;
    el("minGap").textContent =
      mark(current.min) + " · " + label[current.limiting];
    el("marginNote").textContent = trial.fails.length
      ? "Resolve the conflicts above before relying on these gaps."
      : miss
        ? "Short by " +
          mark(short) +
          " on this setting. The pipe geometry still passes the nominal checks."
        : "These five gaps meet the selected reserve on this setting.";
    el("marginNote").dataset.short = String(miss || trial.fails.length > 0);
    el("heldNote").textContent = held
      ? "Release the vent to try a different assembly."
      : "Select a row to change the reference, offset and angle. This proposes a new hole.";
    if (!panel.open) {
      el("reserves").replaceChildren();
      return;
    }
    const key = JSON.stringify([
      h.r,
      h.low,
      h.settings.deck,
      h.settings.hole,
      h.settings.header,
      h.settings.fraction,
      h.settings.required,
      h.choice.span,
      h.choice.tail,
      trial.entry,
      trial.behind,
      reserve,
    ]);
    if (cache !== key) {
      rows = compareMargin(trial, reserve);
      cache = key;
    }
    const list = el("reserves");
    list.replaceChildren();
    for (const { pick, source, side, screen } of rows) {
      const b = document.createElement("button");
      b.dataset.choice = source + side;
      const name =
        (source === "print" ? "Catalog" : "Revit") +
        " · " +
        (side === 1 ? "Toward" : "Away");
      const selected =
        source === h.settings.source &&
        side === h.settings.side &&
        !!pick &&
        Math.abs(h.choice.roll - pick.center) < 1e-8;
      const reason = screen.excluded
        ? "No roll meets this reserve"
        : "No verified center";
      b.innerHTML =
        "<span>" +
        name +
        "</span>" +
        (pick
          ? "<b>" +
            pick.center.toFixed(3) +
            "°</b><small>Smallest gap " +
            mark(margins(pick.result).min) +
            " · " +
            label[margins(pick.result).limiting] +
            "</small>"
          : "<small>" + reason + "</small>");
      b.disabled = held || !pick;
      b.setAttribute("aria-pressed", String(selected));
      b.onclick = () => {
        if (pick && !locked) apply(pick.result);
      };
      list.append(b);
    }
  };
  const update = () => {
    if (last) draw(last, locked);
  };
  input("reserve").onchange = update;
  panel.ontoggle = update;
  const reset = () => {
    cache = "";
    input("reserve").value = "0.03125";
    panel.open = false;
    bridge.clear();
  };
  return { draw, reset };
}

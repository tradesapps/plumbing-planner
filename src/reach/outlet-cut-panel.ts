import { outletCuts } from "./outlet-cuts";
import { fixedBy, DEPTH } from "./model";
import type { Session } from "./session";
import { suggest, reading } from "./cut-plot";

const fmt = (n: number) => Number(n.toFixed(7)) + "″";
export function cutPanel(
  host: HTMLElement,
  preview: (n: number | null) => void,
) {
  host.innerHTML = `<div class="row"><h2>Connector cut</h2><button class="plain" id="useSavedCut"></button></div>
 <div id="cutStatus"></div>
 <div id="cutChoice">
 <div id="cutBounds"></div>
 <div class="selectCut"><label>Tape marks<select id="cutTicks"></select></label>
 <label>Custom (in)<input type="number" min="1.5" max="13.5" step="any" id="pickLength"></label></div>
 </div><small id="cutHelp"></small>`;
  const ticks = host.querySelector<HTMLSelectElement>("#cutTicks")!,
    value = host.querySelector<HTMLInputElement>("#pickLength")!,
    saved = host.querySelector<HTMLButtonElement>("#useSavedCut")!,
    bounds = host.querySelector<HTMLElement>("#cutBounds")!,
    help = host.querySelector<HTMLElement>("#cutHelp")!;
  saved.onclick = () => preview(null);
  ticks.onchange = () => {
    if (ticks.value) preview(Number(ticks.value));
  };
  value.oninput = () => preview(reading(value));
  return (s: Session, point: number[], pending: number | null) => {
    const locked = !!fixedBy(s.locks, "pipe"),
      current = s.pose.gap + 2 * DEPTH,
      cut = pending ?? current;
    const valid = Number.isFinite(cut) && cut >= 1.5 && cut <= 13.5;
    const r = point.every(Number.isFinite) ? outletCuts(s, point) : null;
    saved.textContent =
      (pending === null ? "Saved " : "Use saved ") + fmt(current);
    saved.disabled = pending === null;
    host.querySelector<HTMLElement>("#cutChoice")!.hidden = locked;
    host.querySelector("#cutStatus")!.textContent = locked
      ? "Connector pinned at " + fmt(current)
      : !r
        ? "Enter XYZ to see the range."
        : !r.interval
          ? r.status === "unresolved"
            ? "Could not verify the range."
            : "No cut fits this point with these settings."
          : (r.currentPaths ? "Saved cut fits. " : "Saved cut misses. ") +
            (r.interval[0] === r.interval[1]
              ? "One cut fits."
              : r.marks.length + " marks at 1/16″.");
    bounds.replaceChildren();
    if (r?.interval)
      for (const n of new Set(r.interval)) {
        const b = document.createElement("button");
        b.textContent =
          (r.interval[0] === r.interval[1]
            ? "Try "
            : n === r.interval[0]
              ? "Min "
              : "Max ") + fmt(n);
        b.onclick = () => preview(n);
        b.setAttribute("aria-pressed", String(n === cut));
        bounds.append(b);
      }
    ticks.replaceChildren(
      new Option(r?.marks.length ? "Choose mark" : "No marks", ""),
    );
    for (const n of r?.marks ?? []) ticks.add(new Option(fmt(n), String(n)));
    ticks.disabled = !r?.marks.length;
    ticks.value = r?.marks.includes(cut) ? String(cut) : "";
    if (document.activeElement !== value && (valid || pending === null))
      suggest(value, cut);
    help.textContent = locked
      ? "Release connector to try a different piece."
      : !valid
        ? "Use 1.5–13.5 inches including both sockets."
        : pending !== null
          ? "Trying " + fmt(cut) + ". Apply or pin to save."
          : "Select a bound or mark, or enter a length. Includes both sockets.";
    return valid;
  };
}

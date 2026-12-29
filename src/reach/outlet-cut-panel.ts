import { outletCuts } from "./outlet-cuts";
import { inletCuts } from "./inlet-cuts";
import { fixedBy, DEPTH, LINK } from "./model";
import type { Session } from "./session";
import { suggest, reading } from "./cut-plot";

export type Link = "lead" | "pipe";
export const acceptedCut = (s: Session, link: Link) =>
  (link === "pipe" ? s.pose.gap : (s.pose.lead ?? LINK)) + 2 * DEPTH;
export function validLength(n: number, link: Link) {
  return (
    Number.isFinite(n) &&
    (link === "pipe" ? n >= 1.5 && n <= 13.5 : n > 1.5 && n <= 37.5)
  );
}
const fmt = (n: number) => Number(n.toFixed(7)) + "″";
export function cutPanel(
  host: HTMLElement,
  preview: (n: number | null, link?: Link) => void,
) {
  host.innerHTML = `<div class="row"><h2>Change one cut</h2><button class="plain" id="useSavedCut"></button></div>
 <div id="cutLinks"><button id="selectLead"></button><button id="selectPipe"></button></div>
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
  const lead = host.querySelector<HTMLButtonElement>("#selectLead")!,
    pipe = host.querySelector<HTMLButtonElement>("#selectPipe")!;
  lead.onclick = () => preview(null, "lead");
  pipe.onclick = () => preview(null, "pipe");
  saved.onclick = () => preview(null);
  ticks.onchange = () => {
    if (ticks.value) preview(Number(ticks.value));
  };
  value.oninput = () => preview(reading(value));
  return (s: Session, point: number[], pending: number | null, link: Link) => {
    const locked = fixedBy(s.locks, link),
      current = acceptedCut(s, link),
      cut = pending ?? current;
    const valid = validLength(cut, link);
    const at = point.every(Number.isFinite);
    const a = at ? inletCuts(s, point) : null,
      b = at ? outletCuts(s, point) : null;
    const r = link === "lead" ? a : b;
    value.max = link === "lead" ? "37.5" : "13.5";
    for (const [k, btn, row, name] of [
      ["lead", lead, a, "Inlet"],
      ["pipe", pipe, b, "Connector"],
    ] as const) {
      const label = fixedBy(s.locks, k)
        ? "Held"
        : !row
          ? "—"
          : row.status === "unresolved"
            ? "Unverified"
            : !row.interval
              ? "No fit"
              : row.marks.length === 1
                ? "1 mark"
                : row.marks.length + " marks";
      btn.innerHTML =
        "<b>" +
        name +
        " " +
        fmt(acceptedCut(s, k)) +
        "</b><span>" +
        label +
        "</span>";
      btn.setAttribute("aria-pressed", String(k === link));
    }
    saved.textContent =
      (pending === null ? "Saved " : "Use saved ") + fmt(current);
    saved.disabled = pending === null;
    host.querySelector<HTMLElement>("#cutChoice")!.hidden = !!locked;
    host.querySelector("#cutStatus")!.textContent = locked
      ? (link === "lead" ? "Inlet" : "Connector") + " held at " + fmt(current)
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
        if (link === "lead" && a?.openLow && n === a.interval?.[0]) {
          b.textContent = "Over " + fmt(n);
          b.disabled = true;
        }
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
      ? s.locks[locked] === "installed"
        ? "Held by an installed part. Correct installed records in the lab."
        : "Release downstream pins to change this cut."
      : !valid
        ? link === "lead"
          ? "Enter over 1.5 inches, up to 37.5 inches."
          : "Use 1.5–13.5 inches including both sockets."
        : pending !== null
          ? "Trying " + fmt(cut) + ". Apply or pin to save."
          : "Select a bound or mark, or enter a length. Includes both sockets.";
    return valid;
  };
}

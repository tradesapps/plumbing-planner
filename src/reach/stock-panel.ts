import {
  checkLimits,
  margins,
  type CutLimits,
  type Shortfall,
} from "./cut-limits";
import type { Placement } from "./three-cuts";

export function stockPanel(
  root: HTMLElement,
  initial: CutLimits,
  changed: () => void,
) {
  const pieces = ["inlet", "connector", "outlet"] as const;
  root.innerHTML = `<details id="stock"><summary>Usable pieces <span id="limitSummary"></span></summary>
 <small>Inches including insertion. Leave blank for no cap. Exact keeps a pre-cut length.</small>
 <div class="coords">${pieces.map((name) => "<div><label>" + name + '<input type="number" step="any" min="0" id="cap-' + name + '" placeholder="No cap"></label><label><input type="checkbox" id="exact-' + name + '"> Exact</label></div>').join("")}</div>
 <div id="spare" role="status"></div></details>`;
  const details = root.querySelector("details")!;
  const summary = root.querySelector("#limitSummary")!;
  const output = root.querySelector<HTMLElement>("#spare")!;
  const controls = pieces.map((name) => {
    const amount = root.querySelector<HTMLInputElement>("#cap-" + name)!;
    const exact = root.querySelector<HTMLInputElement>("#exact-" + name)!;
    const cap = initial[name];
    if (cap?.max !== undefined) {
      amount.value = String(cap.max);
      exact.checked = cap.min === cap.max;
      details.open = true;
    }
    amount.oninput = exact.onchange = changed;
    return { name, amount, exact };
  });
  function read() {
    const limits: CutLimits = {};
    for (const { name, amount, exact } of controls) {
      if (!amount.value && !exact.checked && !amount.validity.badInput)
        continue;
      const max = amount.valueAsNumber;
      if (!(max > 0 && Number.isFinite(max))) {
        summary.textContent = "Check " + name;
        throw Error("Enter a positive usable " + name + " length.");
      }
      limits[name] = exact.checked ? { min: max, max } : { max };
    }
    const active = Object.keys(limits).length;
    summary.textContent = active ? active + " active" : "Optional";
    return active ? checkLimits(limits) : undefined;
  }
  function report(fit?: Placement, failed?: Shortfall[]) {
    output.replaceChildren();
    if (!fit && !failed) return;
    const limits = read();
    if (!limits) return;
    const checks =
      failed ?? margins(fit!, limits).filter((x) => x.bound === "max");
    for (const x of checks) {
      const el = document.createElement("div");
      el.dataset.short = String(x.spare < -1e-8);
      const label =
        x.spare < -1e-8
          ? x.bound === "min"
            ? "below minimum"
            : "short"
          : limits[x.piece]?.min !== undefined
            ? "exact"
            : "spare";
      const value = Math.abs(x.spare) < 1e-8 ? 0 : x.spare;
      el.textContent =
        x.piece +
        "  " +
        (value > 0 ? "+" : "") +
        Number(value.toFixed(5)) +
        "″ " +
        label;
      output.append(el);
    }
  }
  return { read, report };
}

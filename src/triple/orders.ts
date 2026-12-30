import { headroom } from "./headroom";
import { coverage } from "./coverage";
const el = (id: string) => document.getElementById(id)!;
const value = (id: string) => (el(id) as HTMLSelectElement).value;

export function orders(selectOrder: (order: string) => void) {
  const ledger = new Map<string, ReturnType<typeof coverage>>();
  const box = el("orders") as HTMLDetailsElement;
  function render() {
    if (!box.open) return;
    const y = -Number(value("depth"));
    const source = value("version") === "print" ? "print" : "revit324";
    const cap = Number(value("capChecks")),
      key = [y, source, cap].join("/");
    if (!ledger.has(key)) ledger.set(key, coverage(y, source, cap));
    const r = ledger.get(key)!;
    const h = headroom(32, -y, source);
    const lower = Math.floor(h.minimum * 10000) / 10000;
    el("longer").innerHTML =
      `<b>More than three bends?</b> ${h.excluded ? "Still too shallow." : "Depth alone leaves it open."} The plumb inlet, first hubs and ¼″/ft fall demand at least ${lower.toFixed(4)}″ below the floor for any number of these 22½°, 45° and 60° hub × hub elbows. This separate bound assumes the first hub stays below the deck.`;
    const title =
      r.excluded === 36
        ? "All 36 excluded in this family"
        : r.witness
          ? `${r.witness} orders with a replayed route`
          : "No route verified · incomplete";
    el("totals").innerHTML =
      `<b>${title}</b><p>✓ ${r.witness} verified · × ${r.excluded} excluded · ? ${r.open} open · … ${r.budget} unfinished</p>`;
    const symbols = { witness: "✓", excluded: "×", open: "?", budget: "…" };
    const path = (i: number) => r.results[i].order.join("° → ") + "°";
    el("orderPlot").innerHTML = r.results
      .map(
        (k, i) =>
          `<button class="${k.status}" data-index="${i}" title="${path(i)}" aria-label="${path(i)} · ${k.status}">${symbols[k.status]}</button>`,
      )
      .join("");
    const select = (i: number) => {
      const item = r.results[i];
      el("orderPlot")
        .querySelectorAll<HTMLButtonElement>("button")
        .forEach((b) =>
          b.setAttribute("aria-pressed", String(Number(b.dataset.index) === i)),
        );
      const note = {
        excluded: "Necessary length, direction, grade or deck conditions fail.",
        open: item.profiles
          ? "Cut replay succeeded. Body separation is unverified."
          : "No witness or complete exclusion.",
        budget: "Audit stopped before deciding.",
        witness: `${item.paths} screened examples on the sampled rolls.`,
      };
      el("orderNote").textContent = path(i) + " · " + note[item.status];
    };
    el("orderPlot")
      .querySelectorAll<HTMLButtonElement>("button")
      .forEach(
        (b) =>
          (b.onclick = () => {
            const i = Number(b.dataset.index);
            if (r.results[i].status === "witness")
              selectOrder(r.results[i].order.join());
            select(i);
          }),
      );
    const open = r.results.findIndex(
      (k) => k.status === "open" || k.status === "budget",
    );
    select(open < 0 ? 0 : open);
    el("scopeNote").textContent =
      `Select a cell. Nine pairs and 27 triples, hub × hub, at X = 36″. ${source === "print" ? "Catalog stops." : "324 Revit setback."} ${r.boxes} outer checks. Budget limits exclusion only. Other parts, more bends and moved openings remain outside this test.`;
  }
  box.ontoggle = render;

  el("capChecks").onchange = render;
  return render;
}

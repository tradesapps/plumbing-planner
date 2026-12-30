import { street, type Street } from "./street";
import { streetBound, headroom } from "./headroom";
const el = (s: string) => document.getElementById(s)!;
const input = (s: string) => el(s) as HTMLInputElement;
const num = (x: number) => Math.abs(x).toFixed(5) + "″";
const gap = (x: number) => num(x) + (x < 0 ? " overlap" : " clear");
export function streetPanel(render: () => void) {
  let side: 1 | -1 = 1;
  const data = input("dimensionSet");
  const options = Array.from(
    document.querySelectorAll<HTMLButtonElement>("[data-hand]"),
  );
  for (const b of options)
    b.onclick = () => {
      side = b.dataset.hand === "1" ? 1 : -1;
      render();
    };
  data.onchange = render;
  const range = input("shortRun");
  range.oninput = render;
  return (depth: number, wallLink: unknown): Street => {
    const source = data.value === "print" ? "print" : "table";
    const short = range.valueAsNumber;
    const two = (["print", "table"] as const).map((version) =>
      street({ side, source: version, short, depth }),
    );
    const solution = two[source === "print" ? 0 : 1],
      { check: k, plan } = solution;
    const q = streetBound(32, depth, source);
    const reserve = k.deckGap;
    const thin = reserve < 1 / 16;
    const report = el("proof"),
      hud = el("readout");
    const label = k.screened
      ? thin
        ? "Fits on paper · tight"
        : "Nominal fit"
      : q.excluded
        ? "Too shallow for this part list"
        : "This layout misses";
    const note =
      reserve < 0
        ? `First hub crosses the underside of the floor by ${num(reserve)}.`
        : `First hub clears the underside of the floor by ${num(reserve)}.`;
    report.className = k.screened ? (thin ? "close" : "yes") : "no";
    report.innerHTML = `<h2>${label}</h2><p>${note} Both street elbows seat directly into the preceding hub.</p>`;
    hud.dataset.state = k.screened ? (thin ? "allowance" : "fits") : "blocked";
    hud.innerHTML = `<b>${source === "print" ? "Catalog" : "Revit"} · ${gap(reserve)}</b><p>${k.screened ? "Nominal geometry · check molded shoulders" : "Conflict shown in coral · diagnostic only"}</p>`;
    el("compareParts").innerHTML = two
      .map(
        ({ input: i, check: c }, index) =>
          `<button data-choice="${i.source}" aria-pressed="${i.source === source}">${index ? "Revit table" : "ABS catalog"}<b class="${c.deckGap < 0 ? "missing" : c.deckGap < 1 / 16 ? "close" : "clear"}">${c.deckGap < 0 ? "−" : "+"}${num(c.deckGap)}</b><small>${c.deckGap < 0 ? "Inside deck" : "Below deck"}</small></button>`,
      )
      .join("");
    el("compareParts")
      .querySelectorAll<HTMLButtonElement>("[data-choice]")
      .forEach(
        (b) =>
          (b.onclick = () => {
            data.value = b.dataset.choice!;
            render();
          }),
      );
    for (const b of options)
      b.setAttribute("aria-pressed", String(Number(b.dataset.hand) === side));
    el("spanValue").textContent = short.toFixed(3) + "″";
    el("reserve").textContent =
      `${thin ? "Short by " + num(1 / 16 - reserve) : num(reserve - 1 / 16) + " left"} against a 1/16″ trial gap. This is an optional field allowance. Compare the 319 elbow stop at 1¼″ in print and 1.31″ in Revit. The 324 and 326 dimensions also change.`;
    const h = headroom(32, depth);
    const best = street({ source, short: 3.125, depth, side: 1 });
    const lower = (x: number) => (Math.floor(x * 1e5) / 1e5).toFixed(5) + "″";
    const high =
      (Math.ceil((depth - best.check.deckGap) * 1e5) / 1e5).toFixed(5) + "″";
    el("limits").innerHTML =
      `<p>With hub × hub elbows only, the catalog requires at least ${lower(h.minimum)} below the floor.</p>
 <p>Adding street elbows with ${source === "print" ? "catalog" : "Revit A/B"} dimensions lowers the necessary depth to ${lower(q.minimum)}. A right turn with 3⅛″ spacing fits at ${high}. The minimum between those depths is unresolved.</p>
 <p>${q.possible.length} of ${q.rows.length} starting sequences remain possible at this depth. ${q.excluded ? "No later turn can undo the required fall." : k.screened ? "The displayed layout passed the model checks." : "Other layouts may fit."}</p>`;
    el("schedule").innerHTML = plan.cuts
      .map(
        (cut, i) =>
          `<span>${i === 0 ? "Vertical" : i === 6 ? "Floor end" : cut === null ? "Direct mate" : "Connector"}</span><b>${cut === null ? "No pipe" : num(cut)}</b>` +
          (i < 6
            ? `<span>ABS ${i === 0 ? 319 : i < 3 ? 326 : 324} · roll</span><b>${plan.rolls[i].toFixed(4)}°</b>`
            : ""),
      )
      .join("");
    el("family").textContent =
      "Plumb drop, first hub below the deck and ¼″/ft minimum fall. ABS 319, two direct 326 elbows, then three 324s. Revit changes the A and B dimensions. The depth bound covers all orders of these parts and 320, 321, 323. The drawing shows one construction.";
    const save = el("streetDownload");
    save.textContent = k.screened
      ? "Save nominal replay"
      : "Save conflict report";
    save.onclick = () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob(
          [
            JSON.stringify(
              {
                scope: "Geometry only. Direct mating shoulders unverified.",
                wallLink,
                ...solution,
              },
              null,
              2,
            ),
          ],
          { type: "application/json" },
        ),
      );
      a.download = k.screened ? "street-replay.json" : "street-conflict.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
    return solution;
  };
}

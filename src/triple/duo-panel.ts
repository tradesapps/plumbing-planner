import { orders, solveDuo, type Mode } from "./duo";
const el = (id: string) => document.getElementById(id)!;
const field = (id: string) => el(id) as HTMLInputElement;
const inch = (n: number) => Math.abs(n).toFixed(4) + "″";
const degree = (n: number) => n.toFixed(4) + "°";
export function duoPanel(render: () => void) {
  let mode: Mode = "swing",
    side: 1 | -1 = 1;
  const list = field("duoList"),
    space = field("exposure");
  list.innerHTML = orders
    .map(
      (r) =>
        `<option value="${r.key}">${r.a.n} + ${r.b.n} · ${r.a.angle}° / ${r.b.angle}°</option>`,
    )
    .join("");
  list.value = "321/323";
  const actions = Array.from(
    document.querySelectorAll<HTMLButtonElement>("[data-move]"),
  );
  for (const b of actions)
    b.onclick = () => {
      mode = b.dataset.move as Mode;
      render();
    };
  el("flipPair").onclick = () => {
    side = side === 1 ? -1 : 1;
    render();
  };
  list.onchange = render;
  space.oninput = render;
  el("lowPair").onclick = () => {
    list.value = "319/323";
    side = 1;
    mode = "swing";
    render();
  };
  return (depth: number) => {
    const r = orders.find((v) => v.key === list.value)!;
    const move = {
      depth,
      side,
      mode,
      exposure: r.direct ? 0 : space.valueAsNumber,
    };
    const selected = solveDuo(r, move);
    const {
      offset,
      yaw,
      shift,
      spins,
      deckGap,
      screened,
      locked,
      cuts,
      closes,
    } = selected;
    const hud = el("readout"),
      proof = el("proof");
    const tight = deckGap < 1 / 16;
    for (const b of actions)
      b.setAttribute("aria-pressed", String(mode === b.dataset.move));
    el("expose").hidden = r.direct;
    el("extraIn").textContent = inch(move.exposure);
    el("flipPair").textContent =
      side === 1 ? "Try left roll" : "Try right roll";
    const title = locked
      ? "Centers too close"
      : !closes
        ? "Check connection"
        : deckGap < 0
          ? "First hub hits deck"
          : !screened
            ? "Clearance unresolved"
            : tight
              ? "Two bends · tight"
              : "Two bends connect";
    const change = locked
      ? "Both pipe axes held"
      : mode === "swing"
        ? `Swing floor pipe ${degree(yaw)} about the far end`
        : `Shift floor pipe ${inch(shift)} ${shift >= 0 ? "right" : "left"}`;
    const explanation = locked
      ? `Both ends can spin and both cuts can change. The closest pair needs ${inch(orders[0].side)} sideways. The fixed axes provide 0.3750″.`
      : `${change}. ${deckGap < 0 ? "Needs another " + inch(deckGap) + " of depth." : inch(deckGap) + " from the first hub to the deck."}`;
    proof.className =
      locked || deckGap < 0 ? "no" : tight || !screened ? "close" : "yes";
    proof.innerHTML = `<h2>${title}</h2><p>${explanation}</p>`;
    hud.dataset.state =
      locked || deckGap < 0
        ? "blocked"
        : tight || !screened
          ? "allowance"
          : "fits";
    hud.innerHTML = `<b>${change}</b><p>${locked ? "No two-fitting closure." : screened ? "Both spins replayed · ¼″/ft exit" : "Diagnostic geometry only."}</p>`;
    el("duoSummary").textContent =
      mode === "swing"
        ? "End point stays put. Bearing changes."
        : mode === "slide"
          ? "Bearing stays put. End point moves."
          : "Fixed point and bearing. Both spins free.";
    const rows = (items: string[][]) =>
      items.map(([a, b]) => `<span>${a}</span><b>${b}</b>`).join("");
    el("duoInfo").innerHTML = rows([
      ["Sideways travel", inch(offset) + (offset < 0 ? " left" : " right")],
      ["Corner spacing", inch(selected.d)],
      ...(locked
        ? [
            ["Available on original axes", inch(r.needed)],
            ["Missing spacing", inch(selected.d - r.needed)],
          ]
        : [
            ["Vertical spin", degree(spins[0])],
            ["Floor spin", degree(spins[1])],
            ["Vertical cut", inch(cuts[0]!)],
            ["Between elbows", r.direct ? "Direct seat" : inch(cuts[1]!)],
            ["Floor cut", inch(cuts[2]!)],
          ]),
    ]);
    el("duoCuts").textContent = locked
      ? "The chosen pair cannot seat at this spacing. Choose Swing or Shift to change one constraint."
      : "Measure the vertical spin from forward and the floor spin from up, each about the axis pointing into its bend. Full cuts include insertion.";
    el("family").textContent =
      "2″ ABS catalog elbows 319, 320, 321, 323, 324 and 326 with hub ends facing both plain pipes. Of 27 compatible ordered pairs, 15 cannot turn far enough. The other 12 allow two roll directions each. Every pair misses the original ⅜″ offset. Moving a line is a separate trial. The ¼″/ft floor grade stays fixed.";
    const save = el("saveDuo");
    save.hidden = !screened;
    save.onclick = () => {
      if (!screened) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob(
          [
            JSON.stringify(
              {
                scope:
                  "Two elbows. Nominal geometry. Bearing or position changed.",
                ...selected,
              },
              null,
              2,
            ),
          ],
          { type: "application/json" },
        ),
      );
      a.download = "two-elbows.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
    return selected;
  };
}

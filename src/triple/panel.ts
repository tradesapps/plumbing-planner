import { control, catalog, type Option3 } from "./catalog";
import { audit45 } from "./audit";
import { baseline, trial } from "../landing/join";
import { fixed, bands } from "../landing/model";
import { reconstruct } from "./check";
const el = (s: string) => document.getElementById(s)!;
const field = (s: string) => el(s) as HTMLInputElement;
const inch = (n: number) => n.toFixed(4) + "″";

export function panel(draw: () => void, back: () => void) {
  const job = { ...baseline(fixed), deck: { x: 36, diameter: 2.625 } };
  const wall = trial(job, 36);
  const checked = audit45(fixed, 35.875, 36.125);
  const cache = new Map<string, ReturnType<typeof catalog>>();
  function rows() {
    const source = field("version").value === "print" ? "print" : "revit324";
    if (!cache.has(source)) cache.set(source, catalog({ ...control, source }));
    return cache.get(source)!;
  }
  let mode = "mix";
  let option: Option3 | undefined;
  function render() {
    option = undefined;
    const isMix = mode === "mix";
    el("mixControls").hidden = !isMix;
    document
      .querySelectorAll<HTMLButtonElement>("[data-set]")
      .forEach((b) =>
        b.setAttribute("aria-pressed", String(mode === b.dataset.set)),
      );
    const read = el("proof"),
      hud = el("readout");
    read.className = isMix ? "yes" : "no";
    hud.dataset.state = isMix ? "fits" : "blocked";
    let heading = "",
      detail = "";
    if (!isMix) {
      const two = mode === "two";
      heading = two
        ? "The hubs overlap"
        : checked.status === "excluded"
          ? "Three 45s still miss"
          : "Coverage unfinished";
      detail = two
        ? `At 36″ the two elbows lack ${inch(-wall.f.link.exposed)} between their lips. The bore permits ±⅛″ of lateral shift. Neither band reaches it.`
        : `Checked ${checked.boxes} roll intervals. No two inner lengths satisfy all four needs together — fall, lateral travel, fitting room and an upper hub below the deck.`;
      el("family").textContent = two
        ? `${bands(fixed, job.deck, false).list.length} of 2 branches intersect the bore, even using the bare pipe radius. A third bend or different angles change the search.`
        : "This exclusion covers three rigid 45° elbows, all rolls, all admissible lengths and the full bore width. The outward calculation gives extra space to uncertain cases.";
    } else {
      const all = rows();
      const row = all.find(
        (k) => k.s.turns.join() === field("sequence").value,
      )!;
      const slider = field("alternative");
      slider.max = String(row.passes.length);
      slider.disabled = row.passes.length < 2;
      option = row.passes[Number(slider.value) - 1];
      const { s, check, clearance, build } = option;
      const used = s.turns.includes(22.5);
      field("version").disabled = !used;
      const other = reconstruct(
        { ...s, source: s.source === "print" ? "revit324" : "print" },
        build,
      );
      heading = "Same hole · nominal connection";
      detail = `${s.turns.join("° → ")}°. Minimum exposed connector ${inch(Math.min(check.exposures[1], check.exposures[2]))}. No change to the upper stack link.`;
      el("number").textContent = slider.value + " of " + row.passes.length;
      el("stats").textContent =
        `The closest pair of modeled parts has at least ${inch(clearance.margin)} between ${clearance.pair.join(" and ")}. ${used ? "Using the other setback without recutting misses by " + inch(other.error) + "." : "This set avoids the disputed 22½° part."}`;
      const label = [
        "Vertical drop",
        "First connector",
        "Second connector",
        "Floor pipe",
      ];
      el("geometry").innerHTML =
        build.cuts
          .map((z, i) => `<span>${label[i]}</span><b>${inch(z)}</b>`)
          .join("") +
        build.rolls
          .map((z, i) => `<span>Roll ${i + 1}</span><b>${z.toFixed(3)}°</b>`)
          .join("");
      el("accuracy").textContent =
        "Replayed from full-precision cuts and rotations. Endpoint error under 0.000001″. Rolls use the forward bend plane as zero.";
      el("family").textContent =
        `${all.filter((a) => a.best).length} of 27 ordered triples returned screened examples. We sampled the first roll every degree and solved the cuts continuously for each compatible direction. Unlisted sequences can still work. Only three 45s receive a separate exclusion test here.`;
    }
    read.innerHTML = `<h2>${heading}</h2><p>${detail}</p>`;
    hud.innerHTML = `<b>${isMix ? option!.s.turns.join("° · ") + "°" : heading}</b><p>Stack and deck opening hold at 36″.</p>`;
    draw();
  }
  function loadRows() {
    const input = field("sequence"),
      selected = input.value;
    input.innerHTML = rows()
      .filter((k) => k.best)
      .map(
        (k) =>
          `<option value="${k.s.turns.join()}">${k.s.turns.join("° → ")}°</option>`,
      )
      .join("");
    input.value = rows().some((k) => k.best && k.s.turns.join() === selected)
      ? selected
      : "60,45,45";
    field("alternative").value = "1";
  }
  document.querySelectorAll<HTMLButtonElement>("[data-set]").forEach(
    (b) =>
      (b.onclick = () => {
        mode = b.dataset.set!;
        render();
      }),
  );
  field("sequence").onchange = () => {
    field("alternative").value = "1";
    render();
  };
  field("version").onchange = () => {
    loadRows();
    render();
  };
  field("alternative").oninput = render;
  el("download").onclick = () => {
    if (!option) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(
            {
              scope:
                "Nominal 2-inch ABS. Assumed fitting profiles. No construction clearance.",
              job,
              wallLink: wall.t.c.cuts.link,
              ...option,
            },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
    );
    a.download = "fixed-drop.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  el("return").onclick = back;
  return {
    job,
    wall,
    option: () => option,
    open() {
      mode = "mix";
      loadRows();
      render();
    },
  };
}

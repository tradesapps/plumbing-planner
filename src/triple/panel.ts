import { duoPanel } from "./duo-panel";
import type { Duo } from "./duo";
import { streetPanel } from "./street-panel";
import type { Street } from "./street";
import { orders } from "./orders";
import { recut, rounded } from "./tape";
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
  let wall = trial(job, 36);
  const updateCoverage = orders((order) => {
    mode = "mix";
    field("sequence").value = order;
    field("precut").checked = false;
    field("alternative").value = "1";
    render();
  });

  const cache = new Map<string, ReturnType<typeof catalog>>();
  function rows() {
    const source = field("version").value === "print" ? "print" : "revit324";
    const key = source + "/" + job.end.y;
    if (!cache.has(key))
      cache.set(key, catalog({ ...control, end: job.end, source }));
    return cache.get(key)!;
  }
  let mode = "mix";
  let direct: Street | undefined;
  const street = streetPanel(render);
  const duo = duoPanel(render);
  let pair: Duo | undefined;
  let option: Option3 | undefined;
  function render() {
    const useStreet = mode === "street";
    const useDuo = mode === "duo";
    pair = undefined;
    el("duoModes").hidden = !useDuo;
    el("duoControls").hidden = !useDuo;
    el("duoSource").hidden = !useDuo;
    el("duoLead").hidden = !useDuo;
    el("lead").hidden = useDuo;
    direct = undefined;
    el("orders").hidden = useStreet || useDuo;
    el("budgetBox").hidden = useStreet || useDuo;
    el("streetSource").hidden = !useStreet;
    el("streetControls").hidden = !useStreet;
    if (!useStreet && !useDuo) updateCoverage();
    option = undefined;
    const isMix = mode === "mix";
    el("mixControls").hidden = !isMix;
    document
      .querySelectorAll<HTMLButtonElement>("[data-set]")
      .forEach((b) =>
        b.setAttribute("aria-pressed", String(mode === b.dataset.set)),
      );
    if (useDuo) {
      pair = duo(-job.end.y);
      draw();
      return;
    }
    if (useStreet) {
      direct = street(-job.end.y, wall.t.c.cuts.link);
      draw();
      return;
    }
    const read = el("proof"),
      hud = el("readout");
    read.className = isMix ? "yes" : "no";
    hud.dataset.state = isMix ? "fits" : "blocked";
    let heading = "",
      detail = "";
    if (!isMix) {
      const two = mode === "two";
      const checked = audit45(job.end, 35.875, 36.125);
      heading = two
        ? "The hubs overlap"
        : checked.status === "excluded"
          ? "Three 45s still miss"
          : "Coverage unfinished";
      detail = two
        ? `At 36″ the two elbows lack ${inch(-wall.f.link.exposed)} between their lips. The bore permits ±⅛″ of lateral shift. Neither band reaches it.`
        : `Checked ${checked.boxes} roll intervals. No two inner lengths satisfy all four needs together — fall, lateral travel, fitting room and an upper hub below the deck.`;
      el("family").textContent = two
        ? `${bands(job.end, job.deck, false).list.length} of 2 branches intersect the bore, even using the bare pipe radius. A third bend or different angles change the search.`
        : "This exclusion covers three rigid 45° elbows, all rolls, all admissible lengths and the full bore width. The outward calculation gives extra space to uncertain cases.";
    } else {
      const all = rows();
      if (!all.some((k) => k.best)) {
        el("mixControls").hidden = true;
        hud.dataset.state = "blocked";
        read.className = "no";
        read.innerHTML =
          "<h2>No verified connection</h2><p>See the 36 fitting orders above for the coverage and any unfinished checks.</p>";
        hud.innerHTML =
          "<b>Fixed end · " +
          inch(-job.end.y) +
          " deep</b><p>No fitting shown.</p>";
        el("family").textContent =
          "No mixed triple was recovered in this trial. Other families and parts require their own checks.";
        draw();
        return;
      }
      const row = all.find(
        (k) => k.s.turns.join() === field("sequence").value,
      )!;
      const slider = field("alternative");
      const precut = field("precut").checked;
      el("preFields").hidden = !precut;
      const L = field("L").valueAsNumber,
        M = field("M").valueAsNumber;
      const invalid = ![L, M].every((n) => n >= 0 && n <= 36);
      const found = precut && !invalid ? recut(row.s, L, M) : null;
      const plans = precut ? (found?.plans ?? []) : row.passes;
      el("solution").hidden = plans.length === 0;
      const used = row.s.turns.includes(22.5);
      field("version").disabled = !used;
      el("family").textContent = precut
        ? "With both connector lengths given, vary the first roll in half-degree steps. Refine sign changes on both directional branches. A tangency or a very narrow roll range may escape this search."
        : "";
      if (plans.length === 0) {
        const title = invalid
          ? "Check both lengths"
          : found?.status === "short"
            ? "Too short for two sockets"
            : "No verified placement found";
        const note = invalid
          ? "Use lengths from 0 to 36 inches."
          : found?.status === "short"
            ? "Each pipe needs at least 1½″ for the two socket insertions."
            : "No result from the sampled rolls survived replay and clearance. Other settings remain possible.";
        read.className = "no";
        read.innerHTML = `<h2>${title}</h2><p>${note}</p>`;
        hud.dataset.state = "blocked";
        hud.innerHTML = `<b>${title}</b>`;
        draw();
        return;
      }
      slider.max = String(plans.length);
      slider.disabled = plans.length < 2;
      option = plans[Number(slider.value) - 1];
      const { s, check, clearance, build } = option;
      const q = rounded(s, build, 1 / 16, 1);
      el("round").innerHTML =
        `<span>Endpoint miss</span><b>${inch(q.error)}</b><span>Axis error</span><b>${q.angle.toFixed(3)}°</b><span>Outlet fall</span><b>${q.grade.toFixed(4)}″/ft</b><span>All legs meet grade</span><b>${q.passesFall ? "Yes" : "No"}</b>`;
      const other = reconstruct(
        { ...s, source: s.source === "print" ? "revit324" : "print" },
        build,
      );
      heading = precut
        ? "Both connector cuts held"
        : "Same hole · nominal connection";
      detail = `${s.turns.join("° → ")}°. Minimum exposed connector ${inch(Math.min(check.exposures[1], check.exposures[2]))}. No change to the upper stack link.`;
      el("number").textContent = slider.value + " of " + plans.length;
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
      if (!precut)
        el("family").textContent =
          `${all.filter((a) => a.best).length} of 27 ordered triples returned screened examples. We sampled the first roll every degree and solved the cuts continuously for each compatible direction. Unlisted sequences can still work. Open the coverage table to see the separate exclusion tests.`;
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
      : rows().some((k) => k.best && k.s.turns.join() === "60,45,45")
        ? "60,45,45"
        : (rows()
            .find((k) => k.best)
            ?.s.turns.join() ?? "");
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
  field("depth").onchange = () => {
    job.end = { ...fixed, y: -Number(field("depth").value) };
    wall = trial(job, 36);
    loadRows();
    render();
  };
  field("version").onchange = () => {
    loadRows();
    render();
  };
  field("alternative").oninput = render;
  for (const name of ["L", "M"])
    field(name).oninput = () => {
      field("alternative").value = "1";
      render();
    };
  field("precut").onchange = () => {
    if (field("precut").checked && option) {
      field("L").value = String(Math.round(option.build.cuts[1] * 16) / 16);
      field("M").value = String(Math.round(option.build.cuts[2] * 16) / 16);
    }
    field("alternative").value = "1";
    render();
  };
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
              preCut: field("precut").checked,
              roundedTrial: rounded(option.s, option.build, 1 / 16, 1),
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
    get wall() {
      return wall;
    },
    option: () => option,
    direct: () => direct,
    pair: () => pair,
    open(streetMode = false, duoMode = false) {
      field("precut").checked = false;
      mode = duoMode ? "duo" : streetMode ? "street" : "mix";
      job.end = streetMode ? { ...fixed, y: -5 } : fixed;
      wall = trial(job, 36);
      field("depth").value = String(-job.end.y);
      field("capChecks").value = "100000";
      loadRows();
      render();
    },
  };
}

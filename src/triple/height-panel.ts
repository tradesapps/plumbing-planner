import { boxPanel } from "./box-panel";
import { heightRange, measure } from "./height-range";
import type { Challenge } from "./return-batch";
import { baseline, trial } from "../landing/join";
import type { PlacedElbows } from "../landing/view";

const e = (id: string) => document.getElementById(id)!;
const f = (v: number) => +v.toFixed(5);

export function heightPanel(
  q: Challenge,
  enabled: boolean,
  display: (
    job: ReturnType<typeof baseline>,
    wall: ReturnType<typeof trial>,
    p: PlacedElbows | null,
  ) => void,
  reset: () => void,
) {
  const box = e("heightStudy");
  box.replaceChildren();
  box.hidden = !enabled;
  if (!enabled) return;
  const toggle = document.createElement("button");
  toggle.id = "checkRise";
  toggle.textContent = "Test ±1/16″ outlet height";
  box.append(toggle);
  toggle.onclick = () => {
    const result = heightRange(q);
    const { p } = result;
    toggle.textContent = "Return to the reported height";
    toggle.onclick = reset;
    for (const id of [
      "transfer",
      "gapLimit",
      "fourth",
      "pipeFaces",
      "cuts",
      "save",
    ])
      e(id).hidden = true;
    const body = document.createElement("div");
    if (p) {
      const all = document.createElement("button");
      all.id = "checkBox";
      all.textContent = "Test all three axes";
      all.onclick = () => {
        all.remove();
        toggle.textContent = "Return to original case";
        boxPanel(q, p, body, display);
      };
      box.append(all);
    }
    box.append(body);
    body.innerHTML =
      '<label for="rise">Outlet height</label><select id="rise"><option value="0.0625">1/16″ higher</option><option value="0">As reported</option><option value="-0.0625">1/16″ lower</option></select><div id="riseReport" aria-live="polite"></div>';
    const rise = e("rise") as HTMLSelectElement;
    const source = e("reference") as HTMLSelectElement;
    const description = {
      retained: "Keep the table layout",
      repositioned: "Move elbows in the same order",
      reordered: "Change the elbow order",
      fourth: "Use a fourth elbow",
      open: "Height range unresolved",
      depth: "Too shallow for the full range",
    }[result.status];
    const show = () => {
      const delta = Number(rise.value);
      const ref = source.value === "family" ? "family" : "print";
      const job = baseline({ ...q.s.end, y: q.s.end.y + delta });
      const target = { ...job, deck: { x: 36, diameter: 2.625 } };
      const wall = trial(target, 36);
      const option = p ? measure(q, p, delta, ref) : null;
      if (option && !option.ok) throw Error("Height trial no longer closes");
      display(target, wall, option);
      const message = option
        ? "Both references cover the height range with recuts."
        : "No common plan verified. Individual readings may still fit.";
      e("result").dataset.state = option ? "witness" : "budget";
      e("result").innerHTML = "<strong>" + description + "</strong>" + message;
      e("readout").textContent = q.id + " · " + description;
      e("target").innerHTML =
        "<b>" +
        (option ? option.s.turns.join("° · ") + "°" : "Height range") +
        "</b>Outlet Y " +
        f(q.s.end.y + delta) +
        "″ · " +
        q.s.end.grade +
        "″/ft";
      const out = e("riseReport");
      if (!p || !option) {
        out.textContent =
          result.status === "depth"
            ? "With Revit stops and a ¼″ gap the high outlet fails even with more hub elbows. Return to check individual heights or other preferences."
            : "No full-range result within the tested menu.";
        return;
      }
      const initial = measure(q, p, 0, ref);
      const original = result.nominal?.s.turns;
      out.innerHTML =
        "<p>Original table order " +
        (original ? original.join("° · ") + "°" : "unavailable") +
        ". Keep the new rolls at all heights. Only cut 1 changes with the reading. Recheck all cuts when switching reference.</p>" +
        '<div class="row"><b>Cut length</b><b>Height change</b></div>' +
        option.build.cuts
          .map(
            (c, i) =>
              '<div class="row"><span>' +
              f(c) +
              "″</span><b>" +
              (i ? "Same" : f(c - initial.build.cuts[i]) + "″") +
              "</b></div>",
          )
          .join("") +
        "<p>Smallest gap " +
        f(option.exposed) +
        "″. Modeled framing reserve " +
        f(option.check.bay) +
        "″ at this reading. Measure before cutting.</p>";
      const save = document.createElement("button");
      save.id = "saveRise";
      save.textContent = "Download this height";
      save.onclick = () => {
        const a = document.createElement("a");
        a.download = "height-" + q.id + "-" + ref + "-" + delta + ".json";
        a.href = URL.createObjectURL(
          new Blob(
            [
              JSON.stringify(
                {
                  ...q,
                  s: option.s,
                  build: option.build,
                  minimumExposed: 0.25,
                  rise: delta,
                  scope:
                    "Synthetic trial at one measured height. Recut before installation.",
                },
                null,
                2,
              ),
            ],
            { type: "application/json" },
          ),
        );
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      };
      out.append(save);
    };
    source.onchange = show;
    rise.onchange = show;
    show();
  };
}

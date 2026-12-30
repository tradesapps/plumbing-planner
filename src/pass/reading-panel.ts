import { reading, type Survey } from "./reading";
import { fixedPacket } from "./fixed-posts";
const num = (x: number) => +x.toFixed(6) + "″";
const word = {
  flips: "Reading can flip the result",
  excluded: "Excluded even with error",
  stable: "One cut holds throughout",
  unresolved: "Different cuts may be needed",
};
export function readingPanel() {
  const panel = document.querySelector<HTMLDetailsElement>("#survey")!;
  panel.innerHTML = `<summary>Does measurement error matter?</summary>
 <label for="radius">Radial uncertainty per hole center</label>
 <select id="radius"><option value="0.0078125">1/128″</option><option value="0.015625">1/64″</option><option selected value="0.03125">1/32″</option><option value="0.0625">1/16″</option><option value="0.125">⅛″</option></select>
 <p>Each square hole can shift in any direction in its stud face. Both faces move together. The riser, stack and fittings stay fixed at their specified positions and dimensions for each cut.</p>
 <div id="reports" aria-live="polite"></div>
 <p>Applies to hole centers only. The 3D view keeps the original readings and selected cut. The comparison uses the full interval search.</p>`;
  const radius = panel.querySelector<HTMLSelectElement>("#radius")!;
  const reports = panel.querySelector<HTMLElement>("#reports")!;
  let current: Survey;
  let key = "";
  function paint() {
    if (!panel.open || !current) return;
    const id = JSON.stringify([current, radius.value]);
    if (id === key) return;
    key = id;
    reports.replaceChildren();
    for (const full of [false, true]) {
      const r = reading(current, full, +radius.value);
      const article = document.createElement("article");
      article.dataset.kind = r.status;
      const nominal =
        r.nominal.status === "found"
          ? "fits"
          : r.nominal.status === "excluded"
            ? "excluded"
            : "unfinished";
      const name = full ? "Extra ⅛″ diameter" : "Pipe alone";
      const good = r.success,
        miss = r.failure;
      const value = r.example;
      const note =
        r.status === "stable"
          ? num(value!.cut) +
            " retains " +
            num(r.gap! - r.radius) +
            " radial margin in the worst case."
          : r.status === "excluded"
            ? "No cut in this range works even with the most favorable hole-center readings."
            : r.status === "flips"
              ? "Recheck stud 3. The other two centers can stay put."
              : "No single cut is confirmed for every reading. A cut might still work after measurement.";
      article.innerHTML = `<small>${name} · nominal ${nominal}</small><h3>${word[r.status]}</h3><p>${note}</p>`;
      if (r.status === "flips") {
        const table = document.createElement("div");
        table.className = "samples";
        table.innerHTML = `<span>Change in depth</span><span>Cut</span><b>${num(good!.error - current.error)}</b><b>${num(good!.trial.witness!.cut)}</b><b>${num(miss!.error - current.error)}</b><b>Excluded</b>`;
        article.append(table);
      }
      if (value && r.status !== "unresolved") {
        const save = document.createElement("button");
        save.textContent =
          r.status === "stable"
            ? "Save tested cut ↓"
            : "Save fitting example ↓";
        save.onclick = () => {
          const a = document.createElement("a");
          a.download = "Reach-reading-" + (full ? "extra" : "pipe") + ".json";
          a.href = URL.createObjectURL(
            new Blob(
              [
                JSON.stringify(
                  {
                    ...fixedPacket(value),
                    survey: {
                      ...current,
                      full,
                      radius: r.radius,
                      status: r.status,
                      failedAt: miss?.error,
                    },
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
        article.append(save);
      }
      reports.append(article);
    }
  }
  panel.ontoggle = paint;
  radius.onchange = paint;
  return {
    update: (s: Survey) => {
      current = s;
      paint();
    },
    reset: () => {
      panel.open = false;
      radius.value = "0.03125";
      key = "";
    },
  };
}

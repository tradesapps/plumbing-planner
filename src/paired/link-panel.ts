import { linkStations, suggestedGrade } from "./bridge";
import type { Trial } from "./trial";

export function linkPanel(t: Trial) {
  const { pins, site, useLink, policy } = t.s;
  const w = linkStations(pins);
  if (!w) return "";
  const active = useLink && ["roomier", "combined"].includes(policy);
  const rows = (["A", "B"] as const).map((k) => {
    const g = suggestedGrade(pins, k, site[k].x);
    const fixed =
      site.vents?.[k] != null || pins.some((p) => p.id.startsWith(k + "."));
    return `<tr><th>${k}</th><td>${w[k].toFixed(5)}″</td><td>${g == null ? "Outside band" : g.toFixed(6) + "″/ft"}${fixed ? " *" : ""}</td></tr>`;
  });
  return `<section class="balanceCard fixedLink">
 <h2>Held main link <small>${active ? "Using centers" : "Sampled grades"}</small></h2>
 <p>${active ? "The two wyes fix where straight branches have to land. The solver also tries the grades that center each drop." : "Holding the link alone can miss a usable slope between the samples."}</p>
 <table><thead><tr><th>Wall</th><th>Wye X</th><th>Direct · centered</th></tr></thead><tbody>${rows.join("")}</tbody></table>
 <button class="reverseBends" data-link="${active ? "off" : "on"}">${active ? "Compare sampled grades" : "Solve from both wyes"} <span>Keep link fixed</span></button>
 <details><summary>What stays fixed?</summary><p>Both ends of the 3″ pipe stay fixed. With A upstream of B and the assumed 601 stops, the wye centers are ⅞″ before one end and 4⅛″ after the other. The displayed slopes apply to straight branches with centered drops. An asterisk means another pin or vent may constrain the slope. Every candidate must pass its own checks. Other layouts can remain untested.</p></details>
 </section>`;
}

import { linkStations, suggestedGrade } from "./bridge";
import type { Trial } from "./trial";

export function linkPanel(t: Trial) {
  const { pins, site, useLink, policy } = t.s;
  const w = linkStations(pins);
  if (!w) return "";
  if (t.link?.excluded) return exclusionCard(t);
  if (t.s.policy === "both")
    return '<button class="reverseBends" data-pattern="roomier">Compare first three</button>';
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
 ${t.s.reading ? "" : '<button class="reverseBends" data-pattern="both">Try bends on both sides</button>'}
 <details><summary>What stays fixed?</summary><p>Both ends of the 3″ pipe stay fixed. With A upstream of B and the assumed 601 stops, the wye centers are ⅞″ before one end and 4⅛″ after the other. The displayed slopes apply to straight branches with centered drops. An asterisk means another pin or vent may constrain the slope. Every candidate must pass its own checks. Other layouts can remain untested.</p></details>
 </section>`;
}

function linkChart(t: Trial, dark = false) {
  const r = t.link!;
  const bounds = [r.upstream, r.downstream, r.A, r.B].flatMap((x) =>
    x ? [x.lo, x.hi] : [],
  );
  const start = Math.min(...bounds),
    width = Math.max(1, Math.max(...bounds) - start);
  const x = (n: number) => 68 + (241 * (n - start)) / width;
  const color = dark ? "#efffff" : "#203c45";
  const accent = dark ? "#88e8cf" : "#03776a";
  const line = dark ? "#59737d" : "#c4d3d4";
  const range = (q: typeof r.A, y: number, name: string) =>
    `<text x="6" y="${y + 4}">Wall ${name}</text><path d="M68 ${y}h241" stroke="${line}" stroke-width="1"/>${q ? `<rect x="${x(q.lo)}" y="${y - 6}" width="${Math.max(2, x(q.hi) - x(q.lo))}" height="12" fill="${dark ? "#ffd497" : "#c67c26"}"/><text x="188" text-anchor="middle" y="${y + 21}">${(Math.floor(q.lo / 1000) / 1000).toFixed(3)} – ${(Math.ceil(q.hi / 1000) / 1000).toFixed(3)}″</text>` : `<text x="188" y="${y + 21}" text-anchor="middle">No direct grade</text>`}`;
  const pin = (p: typeof r.upstream, name: string, anchor: string) =>
    `<path d="M${x(p.lo)} 28v112" stroke="${accent}" stroke-width="1.5" stroke-dasharray="4 3"/><circle cx="${x(p.lo)}" cy="28" r="4" fill="${accent}"/><text x="${x(p.lo)}" text-anchor="${anchor}" y="15">${name} ${(p.lo / 1e6).toFixed(3)}″</text>`;
  return `<svg viewBox="0 0 340 141" role="img" aria-label="Neither fixed wye lies in either direct reach band" fill="${color}" font-size="12" width="100%">
 <path d="M${x(r.upstream.lo)} 28H${x(r.downstream.lo)}" stroke="${accent}" stroke-width="4"/>
 ${range(r.A, 58, "A")}${range(r.B, 108, "B")}${pin(r.upstream, "Wye", "start")}${pin(r.downstream, "Wye", "end")}</svg>`;
}

export function exclusionCard(t: Trial, dark = false) {
  const fourth = t.s.policy === "both";
  const btn = t.s.reading
    ? ""
    : `<button class="reverseBends" data-pattern="${fourth ? "roomier" : "both"}">${fourth ? "Compare first three" : "Try bends on both sides"} <span>Keep link fixed</span></button>`;
  const reason =
    "The first three layouts each need a straight branch. Neither fixed wye reaches either gold band, even using all the room inside the holes.";
  return dark
    ? `<article class="blockedLink"><small>HELD LINK · STATIONS ALONG X</small><strong>Three layouts ruled out</strong>${linkChart(t, true)}<p>${reason}</p>${btn}</article>`
    : `<section class="balanceCard fixedLink"><h2>${fourth ? "Why the first three fail" : "Three layouts ruled out"}</h2>${btn}${linkChart(t)}<p>${reason}</p><p>Both wye orders · continuous slopes · catalog stops. Gold shows outer bounds, not a guarantee of fit.</p></section>`;
}

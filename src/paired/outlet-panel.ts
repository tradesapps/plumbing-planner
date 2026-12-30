import type { Trial } from "./trial";

const fmt = (n: number) => (n / 1e6).toFixed(6) + "″";
export function outletTable(t: Trial) {
  const { outlet: o } = t;
  if (!o.physical.b) return "";
  const modes = ["centered", "reserve", "physical"] as const;
  const label = o.physical.excluded
    ? "All three layouts ruled out"
    : o.reserve.excluded
      ? "All three miss the allowance"
      : o.centered.excluded
        ? "Centering prevents all three"
        : "Remaining main after A";
  return `<details class="proofCard" ${["combined", "roomier"].includes(t.s.policy) ? "open" : ""}>
 <summary>${label}</summary>
 <p>With bends on B, the main past A needs 8″ between wyes and another 2⅜″ for the outlet stop and socket. The table assumes the two vent directions above.</p>
 <table><caption>Remaining length · need 10.375″</caption>
 <thead><tr><th>Drops</th><th>At most</th><th>Short by ≥</th></tr></thead>
 <tbody>${modes
   .map((key, i) => {
     const v = o[key].b;
     const n = v?.upperMicros;
     return `<tr><th>${["Centered", "Inside holes", "Wood only"][i]}</th><td>${n == null ? "—" : fmt(n)}</td><td class="${v?.excluded ? "excluded" : ""}">${n == null ? "No grade" : v?.excluded ? fmt(o.requiredMicros - n) : "—"}</td></tr>`;
   })
   .join("")}</tbody></table>
 <p>Rounded outward. A dash in the last column leaves the question open. Separate spacing checks below cover straight branches and bends on A. No other arrangement is excluded.</p>
 </details>`;
}
export function combinedEmpty(t: Trial) {
  const o = t.outlet;
  const b = o.physical.b;
  if (o.physical.excluded && b?.upperMicros != null) {
    const n = b.upperMicros;
    return `<article><small>FIXED VENTS · THREE LAYOUTS</small><strong>Main ends too soon</strong>
   <svg viewBox="0 0 420 120" role="img" aria-label="Main after the first wye requires at least 10.375 inches" font-size="14" fill="#f4fffd">
   <text x="20" y="22">Wye spacing · 8″</text><text x="400" y="22" text-anchor="end">Outlet · 2⅜″</text>
   <path stroke-width="13" stroke="#a8e8d9" d="M20 42h293"/><path stroke-width="13" stroke="#b7c7d2" d="M315 42h85"/>
   <path stroke-width="13" stroke="#f2b779" d="M20 69h${Math.max(0, (n * 380) / o.requiredMicros)}"/>
   <text x="20" y="103">At most ${fmt(n)} after A</text></svg>
   <p>Short by at least ${fmt(o.requiredMicros - n)} with bends on B, even at zero extra allowance. The wyes also sit too close on the two other paths.</p>
   <span>Nominal fittings · other arrangements remain open</span></article>`;
  }
  return `<article><small>THREE LAYOUTS · SHARED MAIN</small><strong>${t.query.cutoff ? "Search incomplete" : "No route to display"}</strong><p>${o.reserve.excluded ? "All three shapes miss the allowance. A wood-clear alternative is unconfirmed." : "Other settings may work. An empty result alone cannot rule out a fit."}</p></article>`;
}

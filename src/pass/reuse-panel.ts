import { type Connection } from "./connection";
import { type Receiver } from "./receiver";
import { enclose, reuseBound } from "./contain";
const el = (id: string) => document.getElementById(id)!;
const fmt = (x: number) => +x.toFixed(4) + "″";
export function reusePanel(
  r: Receiver,
  q: Connection,
  n: number,
  extra: number,
) {
  const b = reuseBound(r, { extra, source: q.opts.source });
  const m = b.bound;
  const cap = fmt(b.maximum);
  const rows = enclose(r, q.plan, extra),
    row = rows[n];
  el("reuseNote").textContent = !b.fitsSize
    ? "An existing hole or the requested pipe exceeds the diameter limit."
    : m && m.withoutFittings > 0
      ? `Even allowing Ø${cap} at every joist, all ${rows.length} openings to the main still lack at least ${fmt(m.withoutFittings)} of fall. No particular turns assumed.`
      : "Fall alone leaves this question open. Check each opening.";
  el("retain").hidden = !q.draw;
  if (!q.draw) return;
  const { old, choice, faces } = row;
  const span = Math.max(choice.radius * 2.6, row.max * 1.22);
  const scale = 186 / span,
    sx = (z: number) => 150 + scale * (z - choice.z),
    sy = (d: number) => 99 + scale * (d - choice.depth);
  const color =
    row.status === "oversize"
      ? "#ff9975"
      : row.status === "contained"
        ? "#5be1ba"
        : "#ffd068";
  const circle = (h: typeof old, fill: string, stroke: string, dash = "") =>
    `<circle cx="${sx(h.z)}" cy="${sy(h.depth)}" r="${h.radius * scale}" fill="${fill}" stroke="${stroke}" stroke-width="1.6" stroke-dasharray="${dash}"/>`;
  const oldCircle = circle(old, "#78919b44", "#fff");
  const face = faces.reduce((a, b) =>
    Math.hypot(a.depth - old.depth, a.z - old.z) >
    Math.hypot(b.depth - old.depth, b.z - old.z)
      ? a
      : b,
  );
  el("rings").innerHTML =
    `<svg viewBox="0 0 300 198" role="img" aria-label="Existing hole, incoming round pipe section and containing circle at J${row.index}">
 ${circle(choice, "none", color)}${oldCircle}${circle(face, "#3ea7e84d", "#8fd7ff", "4 2")}
 <g font-size="12" font-weight="600"><text x="12" y="18" fill="${color}">J${row.index}</text><text x="12" y="186" fill="white">Original</text>
 <text x="288" y="18" text-anchor="end" fill="#8fd7ff">${extra ? "OD + ⅛″" : "Pipe OD"}</text>
 <text x="288" y="186" text-anchor="end" fill="${color}">Envelope</text></g></svg>`;
  el("reuseResult").textContent =
    `J${row.index} · ${row.status === "oversize" ? "Too large" : row.status === "contained" ? "Within size and edge limits" : "Needs confirmation"}`;
  el("reuseSizes").innerHTML =
    `<span>Original diameter</span><b>${fmt(old.radius * 2)}</b>
 <span>At least</span><b>${fmt(row.minimum)}</b>
 <span>Contains both faces</span><b>${fmt(row.sufficient)}</b>
 <span>Diameter limit</span><b>${cap}</b>
 <span>Edge distance · 2″ goal</span><b>${fmt(row.edge)}</b>`;
  el("reuseText").textContent =
    `${rows.filter((i) => i.status === "oversize").length} of ${rows.length} exceed the size limit for this route. Select another joist above to compare. The sketch uses the original hole even in a hypothetical layout.`;
}

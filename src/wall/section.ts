import type { Analysis as Result } from "./model";
import { crossing } from "../shower/opening";

// Exact axial slice through z = 14 (wall) or 30 (main). Convert both
// crossings to a local sketch where the pipe runs top to bottom. For the
// joist, page down is +X and page right is +Y. One scale for both axes.
export function slice(m: Result, joist: boolean) {
  const item = joist
      ? m.bores[2]
      : m.bores[0].radialGap < m.bores[1].radialGap
        ? m.bores[0]
        : m.bores[1],
    hole = m.bores[joist ? 2 : 1].bore;
  const pipe = m.pipe[item.id];
  const pos = (s: number) =>
    joist
      ? pipe.a.y + ((s - pipe.a.x) * pipe.axis.y) / pipe.axis.x - hole.center.y
      : crossing(pipe.a, pipe.axis, -s).x - hole.center.x;
  const wood = m.job.site.members;
  const boards = (joist ? [wood[4]] : [wood[1], wood[0]]).map((w) => ({
    offset: joist
      ? 0
      : m.bores[w.kind === "plate" ? 1 : 0].bore.center.x - hole.center.x,
    title: w.kind === "joist" ? "Joist" : w.kind === "plate" ? "Plate" : "Deck",
    top: joist ? w.box.min.x : -w.box.max.y,
    bottom: joist ? w.box.max.x : -w.box.min.y,
  }));
  const top = boards[0].top,
    bottom = boards[boards.length - 1].bottom;
  const cos = Math.abs(joist ? pipe.axis.x : pipe.axis.y);
  const radius = pipe.od / (2 * cos),
    outer = (pipe.od + m.job.site.holeClearanceIn) / (2 * cos);
  return {
    boards,
    top,
    bottom,
    pos,
    radius,
    outer,
    inner: radius - (joist ? 0.216 : 0.154) / cos,
    hole: hole.diameterIn / 2,
    item,
  };
}
export function section(m: Result, joist: boolean) {
  const { boards, top, bottom, pos, radius, outer, inner, hole, item } = slice(
    m,
    joist,
  );
  const scale = joist ? 58 : 70,
    center = 184,
    mid = 154;
  const y = (v: number) => mid + (v - (top + bottom) / 2) * scale;
  const x = (v: number) => center + v * scale;
  const edge = (u: number, v: number) =>
    `M${x(pos(top - 0.52) + u)} ${y(top - 0.52)} L${x(pos(bottom + 0.52) + v)} ${y(bottom + 0.52)}`;
  const edgeLine = (u: number) => `<path d="${edge(u, u)}"/>`;
  function band(a: number, b: number) {
    return `<polygon points="${x(pos(top - 0.52) + a)},${y(top - 0.52)} ${x(pos(bottom + 0.52) + a)},${y(bottom + 0.52)} ${x(pos(bottom + 0.52) + b)},${y(bottom + 0.52)} ${x(pos(top - 0.52) + b)},${y(top - 0.52)}"/>`;
  }
  const rectangles = (clip: boolean) =>
    boards
      .map((w) => {
        const h = y(w.bottom) - y(w.top),
          left = x(w.offset - hole),
          right = x(w.offset + hole);
        const style = clip ? "" : 'fill="url(#wood)" stroke="#7f5835"';
        const panels = `<rect x="4" y="${y(w.top)}" width="${left - 4}" height="${h}" ${style}/><rect x="${right}" y="${y(w.top)}" width="${364 - right}" height="${h}" ${style}/>`;
        if (clip) return panels;
        return (
          panels +
          `<text x="${left / 2 + 2}" y="${y(w.top) + h / 2 + 4}" fill="#412914">${w.title}</text><text x="${(right + 364) / 2}" y="${y(w.top) + h / 2 + 4}" fill="#412914">${(w.bottom - w.top).toFixed(2)}″</text>`
        );
      })
      .join("");
  const color = item.ok
    ? "#77e0c1"
    : item.radialGap < 0
      ? "#ff7765"
      : "#ffbf63";
  const overlap = item.radialGap < 0;
  return `<section class="slice">
 <h2>${joist ? "Joist" : "Plate and deck"} · axial section</h2>
 <svg viewBox="0 0 368 294" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="True-scale section of the pipe and opening. ${joist ? "Main runs left to right in the room, down on the page." : "Drop runs down."}">
 <defs>
 <pattern id="wood" patternUnits="userSpaceOnUse" width="10" height="10"><rect width="10" height="10" fill="#e2b880"/><path d="M0 10L10 0" stroke="#c79862" stroke-width=".8"/></pattern>
 <clipPath id="clash">${rectangles(true)}</clipPath>
 </defs>
 <g text-anchor="middle" font-size="12" font-weight="600">
 ${rectangles(false)}
 <path stroke="#bdcbd2" stroke-width="1" stroke-dasharray="4 4" d="M${x(-hole)} 22V${y(top)}M${x(hole)} 22V${y(top)}"/>
 <path d="M${x(-hole)} 19H${x(hole)}M${x(-hole)} 14V24M${x(hole)} 14V24" stroke="#bdcbd2"/>
 <rect x="123" y="6" width="122" height="22" fill="#162935"/>
 <text x="184" y="23" fill="white">Ø ${(hole * 2).toFixed(3)}″ bore</text>
 <g fill="#eff4f5">${band(-radius, -inner)}${band(inner, radius)}</g>
 <g fill="#ff5749" fill-opacity=".85" clip-path="url(#clash)">${band(-radius, radius)}</g>
 <g stroke="${color}" stroke-width="1.7" stroke-dasharray="5 3">${edgeLine(-outer)}${edgeLine(outer)}</g>
 <text x="184" y="149" fill="white">${item.od.toFixed(3)}″ OD</text>
 <text x="184" y="167" fill="#bcd1db">${joist ? "Main ↓" : "Drop ↓"}</text>
 </g></svg>
 <strong style="color:${color}">${Math.abs(item.radialGap).toFixed(4)}″ ${overlap ? "overlap" : "at the tightest point"}</strong>
 <p>Dashed lines include ⅛″ extra diameter. ${item.ok ? "The reserve fits." : overlap ? "Red shows interference." : "The reserve extends into the wood."}</p>
 <small>Equal scales · ${joist ? "Main shown vertically" : "Front view"}</small>
 </section>`;
}

import type { Pass } from "./check";

// Elevation differences are tiny compared with the run. Draw the pipe
// center against each gate's permitted center range in a magnified section.
export function plot(r: Pass, selected: number, uncertainty: number) {
  const lo =
    Math.min(
      ...r.rows.flatMap((h) => [
        h.depth - Math.abs(h.spare) - uncertainty,
        h.depthAtPipe,
      ]),
    ) - 0.15;
  const hi =
    Math.max(
      ...r.rows.flatMap((h) => [
        h.depth + Math.abs(h.spare) + uncertainty,
        h.depthAtPipe,
      ]),
    ) + 0.15;
  const W = 610,
    x = (s: number) => 52 + (s / r.span) * (W - 104),
    y = (depth: number) => 35 + ((depth - lo) / (hi - lo)) * 108;
  const color = r.edge >= 0 ? "#67e4c3" : "#ffab87";
  const marks = r.rows
    .map((h, i) => {
      const X = x(h.s),
        Y = y(h.depth),
        c = y(h.depthAtPipe);
      const spare = Math.max(0, h.spare);
      const band = (wiggle: number, stroke: string, width: number) =>
        `<path d="M${X} ${y(h.depth - wiggle)} V${y(h.depth + wiggle)}" stroke="${stroke}" stroke-width="${width}"/>`;
      return `<g data-gate="${i}" role="button" tabindex="0" aria-label="Inspect joist ${h.index}">
  <rect x="${X - 28}" width="56" height="169" rx="7" fill="${i === selected ? "#ffffff14" : "transparent"}"/>
  <text x="${X}" y="20">J${h.index}</text>
  <path d="M${X} 30V145" stroke="#b0d0dd42" stroke-dasharray="4 3"/>
  ${uncertainty ? band(spare + uncertainty, "#ced8e054", 18) : ""}
  ${band(spare, "#6cdac4", 12)}
  <path d="M${X - 17} ${Y}h34" stroke="#fff" stroke-width="2"/>
  <circle cx="${X}" cy="${c}" r="5" stroke="#102732" stroke-width="2" fill="${color}"/>
  <text x="${X}" y="163">${+h.s.toFixed(1)}″</text></g>`;
    })
    .join("");
  return `<div class="key"><b>Fall along the run →</b><span>Vertical scale enlarged</span></div>
 <svg viewBox="0 0 610 174" role="group" aria-label="Elevation diagram, upstream to downstream">
 <polyline points="${r.rows.map((h) => x(h.s) + "," + y(h.depthAtPipe)).join(" ")}" fill="none" stroke="${color}" stroke-width="3"/>
 ${marks}</svg><div class="legend"><span style="color:${color}">━ Pipe axis</span><span>— Bore center</span><span style="color:#6cdac4">▮ Axis room</span>${uncertainty ? "<span>▮ Uncertainty</span>" : ""}</div>`;
}

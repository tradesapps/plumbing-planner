import { writeFile } from "node:fs/promises";
import type { Lane3Site } from "../src/lane3/site";
import type { NetworkFitting, PortNetwork, PortNetworkFinding, PortPoint } from "../src/lane3/port-network-checker";

const esc = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const line = (a: PortPoint, b: PortPoint, project: (p: PortPoint) => [number, number], color: string, width = 2) => {
  const [x1, y1] = project(a); const [x2, y2] = project(b);
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`;
};

function centerOf(network: PortNetwork, id: string): PortPoint | undefined {
  const pipe = network.pipes.find((item) => item.id === id);
  if (pipe) {
    const a = network.ports.find((port) => port.id === pipe.fromPortId)?.point;
    const b = network.ports.find((port) => port.id === pipe.toPortId)?.point;
    if (a && b) return { x: (a.x+b.x)/2, y: (a.y+b.y)/2, z: (a.z+b.z)/2 };
  }
  const fitting: NetworkFitting | undefined = network.fittings.find((item) => item.id === id);
  if (!fitting) return undefined;
  const points = fitting.ports.map((item) => network.ports.find((port) => port.id === item.portId)?.point)
    .filter((point): point is PortPoint => !!point);
  if (!points.length) return undefined;
  return points.reduce((sum, p) => ({ x: sum.x + p.x/points.length, y: sum.y + p.y/points.length,
    z: sum.z + p.z/points.length }), { x: 0, y: 0, z: 0 });
}

function markerPoint(network: PortNetwork, site: Lane3Site, objectId?: string): PortPoint | undefined {
  if (!objectId) return undefined;
  const id = [...network.pipes.map((item) => item.id), ...network.fittings.map((item) => item.id)]
    .find((item) => objectId === item || objectId.startsWith(`${item}/`) || objectId.includes(`${item}/`));
  const point = id ? centerOf(network, id) : undefined;
  if (point) return point;
  const member = site.members.find((item) => objectId.includes(item.id));
  return member ? { x: (member.box.min.x+member.box.max.x)/2, y: (member.box.min.y+member.box.max.y)/2,
    z: (member.box.min.z+member.box.max.z)/2 } : undefined;
}

/** Shared SVG renderer for rejected-search and hand-built checker diagnostics. */
export async function drawNetworkViews(network: PortNetwork, site: Lane3Site, findings: Array<Pick<PortNetworkFinding, "rule" | "objectId">>,
  outputPrefix: string, title: string, footer = "Blue: main drain · orange: shower branch · red: checker findings."): Promise<void> {
  const points = [...network.ports.map((port) => port.point), ...site.members.flatMap((item) => [item.box.min, item.box.max])];
  for (const kind of ["top", "side"] as const) {
    const listRows = Math.ceil(findings.length / 2);
    const width = 2500, height = Math.max(850, 55 + listRows * 18 + 80), pad = 55, plotWidth = 1150;
    const xs = points.map((p) => p.x), ys = points.map((p) => p.y), zs = points.map((p) => p.z);
    const bounds = kind === "top"
      ? { minA: Math.min(0, ...xs)-4, maxA: Math.max(144, ...xs)+4, minB: Math.min(0, ...zs)-4, maxB: Math.max(216, ...zs)+4 }
      : { minA: Math.min(0, ...xs)-4, maxA: Math.max(144, ...xs)+4, minB: Math.min(-12, ...ys)-1,
        maxB: Math.max(4, ...ys.filter((y) => y < 110))+1 };
    const sx = (plotWidth-2*pad)/(bounds.maxA-bounds.minA), sy = (height-2*pad)/(bounds.maxB-bounds.minB);
    const project = (p: PortPoint): [number,number] => kind === "top"
      ? [pad+(p.x-bounds.minA)*sx, height-pad-(p.z-bounds.minB)*sy]
      : [pad+(p.x-bounds.minA)*sx, height-pad-(p.y-bounds.minB)*sy];
    const parts = [`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
      `<rect width="100%" height="100%" fill="#fff"/><text x="30" y="30" font-family="sans-serif" font-size="19" font-weight="bold">${esc(title)} — ${kind === "top" ? "Top (x / z)" : "Side (x / y)"}</text>`];
    for (const member of site.members) {
      if (!["joist","stud","plate"].includes(member.kind)) continue;
      const min = kind === "top" ? [member.box.min.x,member.box.min.z] : [member.box.min.x,member.box.min.y];
      const max = kind === "top" ? [member.box.max.x,member.box.max.z] : [member.box.max.x,member.box.max.y];
      const [x1,y1] = project({x:min[0], y:min[1], z:0}); const [x2,y2] = project({x:max[0], y:max[1], z:0});
      parts.push(`<rect x="${Math.min(x1,x2)}" y="${Math.min(y1,y2)}" width="${Math.max(1,Math.abs(x2-x1))}" height="${Math.max(1,Math.abs(y2-y1))}" fill="${member.kind === "joist" ? "#969da3" : "#c5a46d"}" fill-opacity="0.48" stroke="#555"/>`);
    }
    if (kind === "top") for (const opening of site.openings.filter((item) => /^hole-[1-4]$/.test(item.id))) {
      const [x,y] = project(opening.center); const r = Math.max(5, opening.diameterIn/2*sx);
      parts.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="#111" stroke-width="2"/><text x="${x+5}" y="${y-5}" font-family="sans-serif" font-size="13">${esc(opening.id)}</text>`);
    }
    for (const modification of network.modifications ?? []) if (modification.kind === "move-hole" && modification.from && modification.to) {
      const [fx,fy] = project(modification.from); const [tx,ty] = project(modification.to);
      parts.push(`<circle cx="${fx}" cy="${fy}" r="5" fill="none" stroke="#555" stroke-dasharray="3 2"/><circle cx="${tx}" cy="${ty}" r="6" fill="#f0bd27" stroke="#8a6100"/><path d="M ${fx} ${fy} L ${tx} ${ty}" stroke="#8a6100" stroke-width="2"/>`);
    }
    const showerLabelPipeId = network.pipes.find((pipe) => pipe.id === "drain.fixture-4.segment-5")?.id ??
      network.pipes.find((pipe) => pipe.id === "arm.fixture-4")?.id ??
      network.pipes.find((pipe) => pipe.id.startsWith("arm.fixture-4."))?.id ??
      network.pipes.find((pipe) => pipe.id.includes("fixture-4"))?.id;
    for (const pipe of network.pipes) {
      const a = network.ports.find((port) => port.id === pipe.fromPortId)?.point;
      const b = network.ports.find((port) => port.id === pipe.toPortId)?.point;
      if (!a || !b) continue;
      const color = pipe.id.includes("fixture-4") ? "#e66a00" : pipe.id.startsWith("main.") ? "#135eab" : "#4a8878";
      parts.push(line(a,b,project,color,pipe.id.includes("fixture-4") ? 4 : pipe.id.startsWith("main.") ? 5 : 2));
      if (kind === "side" && pipe.id === showerLabelPipeId) {
        const midpoint={x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2};
        const [x,y] = project(midpoint);
        parts.push(`<text x="${x+5}" y="${y-7}" font-family="sans-serif" font-size="11" fill="#a74700">shower branch</text>`);
      }
    }
    findings.forEach((finding, index) => {
      const p = markerPoint(network,site,finding.objectId); if (!p) return;
      const [x,y] = project(p);
      // Keep a precise marker at the object; the finding list lives in the right margin.
      // Long leaders cross the plan and obscure the pipe geometry.
      parts.push(`<circle cx="${x}" cy="${y}" r="7" fill="none" stroke="#d00000" stroke-width="3"/>`);
      const column = Math.floor(index / listRows);
      const row = index % listRows;
      const rowY = 54 + row * 18;
      const xText = 1230 + column * 620;
      parts.push(`<text x="${xText}" y="${rowY}" font-family="sans-serif" font-size="10" fill="#b00000">${esc(finding.rule)}${finding.objectId ? ` @${esc(finding.objectId)}` : ""}</text>`);
    });
    if (kind === "side") {
      const hole2 = site.openings.find((item) => item.id === "hole-2");
      if (hole2) {
        const holeCenter = hole2.center;
        const member = site.members.find((item) => item.id === hole2.memberId);
        const planeX = member ? (member.box.min.x + member.box.max.x) / 2 : holeCenter.x;
        const showerPipes = network.pipes.filter((pipe) => pipe.id === "arm.fixture-4" || pipe.id.startsWith("arm.fixture-4.") ||
          pipe.id.startsWith("drain.fixture-4.segment-"));
        const crossings = showerPipes.flatMap((pipe) => {
          const a = network.ports.find((port) => port.id === pipe.fromPortId)?.point;
          const b = network.ports.find((port) => port.id === pipe.toPortId)?.point;
          if (!a || !b || Math.abs(b.x - a.x) < 1e-8 || planeX < Math.min(a.x,b.x)-1e-8 || planeX > Math.max(a.x,b.x)+1e-8) return [];
          const t = (planeX-a.x)/(b.x-a.x);
          return [{ x: planeX, y: a.y+(b.y-a.y)*t, z: a.z+(b.z-a.z)*t }];
        });
        const crossing = crossings[0];
        const hole2Move = (network.modifications ?? []).find((item) => item.kind === "move-hole" && item.replacesOpeningId === "hole-2");
        const usesHole2 = (network.pipes ?? []).some((pipe) => pipe.penetrations?.some((use) => use.openingId === "hole-2")) || !!hole2Move;
        const routeKind = network.pipes.some((pipe) => pipe.id.startsWith("drain.fixture-4.segment-"))
          ? "estimated route" : "candidate";
        const [hx,hy] = project(holeCenter);
        parts.push(`<circle cx="${hx}" cy="${hy}" r="7" fill="none" stroke="#555" stroke-dasharray="3 2"/><text x="${hx+9}" y="${hy-7}" font-family="sans-serif" font-size="11" fill="#444">hole-2 center (z=${holeCenter.z.toFixed(2)})</text>`);
        if (crossing) {
          const [cx,cy] = project(crossing);
          parts.push(`<path d="M ${cx-7} ${cy-7} L ${cx+7} ${cy+7} M ${cx-7} ${cy+7} L ${cx+7} ${cy-7}" stroke="#d00000" stroke-width="3"/>`);
          const holeUse = usesHole2 ? `${routeKind} uses hole-2` : `${routeKind} does not use hole-2`;
          parts.push(`<text x="60" y="${height-64}" font-family="sans-serif" font-size="12" fill="#15508a">Shower crosses hole-2 joist plane at y=${crossing.y.toFixed(3)} in, z=${crossing.z.toFixed(2)} in; ${holeUse}.</text>`);
        } else {
          parts.push(`<text x="60" y="${height-64}" font-family="sans-serif" font-size="12" fill="#15508a">Shower does not cross the hole-2 joist plane.</text>`);
        }
        if (network.pipes.some((pipe) => pipe.id === "arm.fixture-4" || pipe.id.startsWith("arm.fixture-4."))) {
          parts.push(`<text x="60" y="${height-46}" font-family="sans-serif" font-size="12" fill="#b00020">Separate straight-chain bound: required -4.45693 in, highest legal -4.60417 in; short by 0.14723 in.</text>`);
        }
      }
    }
    parts.push(`<text x="30" y="${height-20}" font-family="sans-serif" font-size="12" fill="#444">${esc(footer)}</text></svg>`);
    await writeFile(`${outputPrefix}-${kind}.svg`,parts.join("\n"));
  }
}

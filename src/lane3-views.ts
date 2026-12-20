import type { Lane3Site } from "./lane3/site";
import type { NetworkFitting, PortNetwork, PortNetworkFinding, PortPoint } from "./lane3/port-network-checker";

const esc = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

function centerOf(network: PortNetwork, id: string): PortPoint | undefined {
  const pipe = network.pipes.find((item) => item.id === id);
  if (pipe) {
    const a = network.ports.find((port) => port.id === pipe.fromPortId)?.point;
    const b = network.ports.find((port) => port.id === pipe.toPortId)?.point;
    if (a && b) return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 };
  }
  const fitting: NetworkFitting | undefined = network.fittings.find((item) => item.id === id);
  if (!fitting) return undefined;
  const points = fitting.ports.map((item) => network.ports.find((port) => port.id === item.portId)?.point)
    .filter((point): point is PortPoint => !!point);
  if (!points.length) return undefined;
  return points.reduce((sum, point) => ({
    x: sum.x + point.x / points.length,
    y: sum.y + point.y / points.length,
    z: sum.z + point.z / points.length,
  }), { x: 0, y: 0, z: 0 });
}

function markerPoint(network: PortNetwork, site: Lane3Site, objectId?: string): PortPoint | undefined {
  if (!objectId) return undefined;
  const id = [...network.pipes.map((item) => item.id), ...network.fittings.map((item) => item.id)]
    .find((item) => objectId === item || objectId.startsWith(`${item}/`) || objectId.includes(`${item}/`));
  const point = id ? centerOf(network, id) : undefined;
  if (point) return point;
  const member = site.members.find((item) => objectId.includes(item.id));
  return member
    ? {
        x: (member.box.min.x + member.box.max.x) / 2,
        y: (member.box.min.y + member.box.max.y) / 2,
        z: (member.box.min.z + member.box.max.z) / 2,
      }
    : undefined;
}

/** Compact top or side drawing of a Lane 3 network for the planner UI. */
export function lane3ViewSvg(
  network: PortNetwork,
  site: Lane3Site,
  findings: Array<Pick<PortNetworkFinding, "rule" | "objectId">>,
  kind: "top" | "side",
  title: string,
): string {
  const points = [...network.ports.map((port) => port.point), ...site.members.flatMap((item) => [item.box.min, item.box.max])];
  const width = 1100;
  const height = 640;
  const pad = 28;
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const zs = points.map((point) => point.z);
  const bounds = kind === "top"
    ? { minA: Math.min(0, ...xs) - 4, maxA: Math.max(144, ...xs) + 4, minB: Math.min(0, ...zs) - 4, maxB: Math.max(216, ...zs) + 4 }
    : { minA: Math.min(0, ...xs) - 4, maxA: Math.max(144, ...xs) + 4, minB: Math.min(-12, ...ys) - 1, maxB: Math.max(4, ...ys.filter((y) => y < 110)) + 1 };
  const sx = (width - 2 * pad) / Math.max(bounds.maxA - bounds.minA, 1);
  const sy = (height - 2 * pad) / Math.max(bounds.maxB - bounds.minB, 1);
  const project = (point: PortPoint): [number, number] => kind === "top"
    ? [pad + (point.x - bounds.minA) * sx, height - pad - (point.z - bounds.minB) * sy]
    : [pad + (point.x - bounds.minA) * sx, height - pad - (point.y - bounds.minB) * sy];

  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">`,
    `<rect width="100%" height="100%" fill="#fffdf8"/>`,
    `<text x="12" y="18" font-family="sans-serif" font-size="13" font-weight="bold">${esc(title)} — ${kind === "top" ? "Top (x / z)" : "Side (x / y)"}</text>`,
  ];

  for (const member of site.members) {
    if (!["joist", "stud", "plate"].includes(member.kind)) continue;
    const min = kind === "top" ? [member.box.min.x, member.box.min.z] : [member.box.min.x, member.box.min.y];
    const max = kind === "top" ? [member.box.max.x, member.box.max.z] : [member.box.max.x, member.box.max.y];
    const [x1, y1] = project({ x: min[0], y: min[1], z: 0 });
    const [x2, y2] = project({ x: max[0], y: max[1], z: 0 });
    parts.push(`<rect x="${Math.min(x1, x2)}" y="${Math.min(y1, y2)}" width="${Math.max(1, Math.abs(x2 - x1))}" height="${Math.max(1, Math.abs(y2 - y1))}" fill="${member.kind === "joist" ? "#969da3" : "#c5a46d"}" fill-opacity="0.48" stroke="#555"/>`);
  }

  if (kind === "top") {
    for (const opening of site.openings.filter((item) => item.memberKind === "joist" && item.status === "existing")) {
      const [x, y] = project(opening.center);
      const r = Math.max(3, opening.diameterIn / 2 * sx);
      parts.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="#111" stroke-width="1.5"/>`);
    }
  }

  for (const pipe of network.pipes) {
    const a = network.ports.find((port) => port.id === pipe.fromPortId)?.point;
    const b = network.ports.find((port) => port.id === pipe.toPortId)?.point;
    if (!a || !b) continue;
    const [x1, y1] = project(a);
    const [x2, y2] = project(b);
    const shower = pipe.id.includes("fixture-4");
    const main = pipe.id.startsWith("main.");
    const color = shower ? "#e66a00" : main ? "#135eab" : pipe.service === "dry-vent" ? "#3d6f8f" : "#4a8878";
    parts.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${shower || main ? 3.2 : 2}" stroke-linecap="round"/>`);
  }

  for (const finding of findings) {
    const point = markerPoint(network, site, finding.objectId);
    if (!point) continue;
    const [x, y] = project(point);
    parts.push(`<circle cx="${x}" cy="${y}" r="5" fill="none" stroke="#d00000" stroke-width="2"/>`);
  }

  parts.push(`<text x="12" y="${height - 10}" font-family="sans-serif" font-size="11" fill="#444">Blue: main · orange: shower · red rings: checker findings</text>`);
  parts.push("</svg>");
  return parts.join("");
}

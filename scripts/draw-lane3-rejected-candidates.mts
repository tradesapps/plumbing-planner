import { mkdir, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import bathroom from "../tests/fixtures/thomas-bathroom-2026-12-08.json";
import type { JobInput } from "../src/job";
import { adaptJobToLane3 } from "../src/lane3/job-input-adapter";
import { existingHoleChainGradeWitness } from "../src/lane3/joist-escape";
import { searchPortNetworks, type PortNetworkSearchInput } from "../src/lane3/port-network-search";
import type { NetworkFitting, PortNetwork, PortPoint } from "../src/lane3/port-network-checker";
import { drawNetworkViews } from "./lane3-svg";

const maxBoxes = Number(process.env.LANE3_DIAGNOSTIC_BOXES ?? 1000);
const EPS = 1e-7;
const adapted = adaptJobToLane3(bathroom.job as unknown as JobInput, {
  maxTopologies: 10000, maxBoxes, coarseStepIn: 12,
});
if (adapted.status !== "ready") throw new Error(adapted.missingInputs.join(", "));
const input: PortNetworkSearchInput = { ...adapted.input, maxBoxes };
const rejected: Array<{ network: PortNetwork; findings: Array<{ rule: string; objectId?: string; message: string }>;
  context: { tier: 0 | 1 | 2; stage: string; inputVariant?: string; candidateFamily?: string } }> = [];
const result = searchPortNetworks({ ...input, onRejectedCandidate(network, checked, context) {
  const findings = [
    ...checked.violations.map((item) => ({ rule: item.rule, objectId: item.objectId, message: item.message })),
    ...checked.needsReview.map((item) => ({ rule: item.rule, objectId: item.objectId, message: item.message })),
    ...checked.unsupportedRules.map((message) => ({ rule: "unsupported rule", message })),
  ];
  rejected.push({ network: structuredClone(network), findings,
    context: context ?? { tier: 0, stage: "unknown" } });
} });
const lastStageByInput = new Map<string, NonNullable<typeof result.tierSearchStats>[number]>();
for (const entry of result.tierSearchStats ?? []) lastStageByInput.set(entry.inputVariant ?? "fixed outlets", entry);
const finalStageKeys = new Set([...lastStageByInput].map(([variant, entry]) =>
  `${variant}|${entry.tier}|${entry.stage ?? "default"}`));
const finalStageCandidates = rejected.filter((entry) => finalStageKeys.has(
  `${entry.context.inputVariant ?? "fixed outlets"}|${entry.context.tier}|${entry.context.stage}`));
const reportedCandidates = finalStageCandidates.length ? finalStageCandidates : rejected;
const newFamilyCandidates = rejected.filter((entry) => entry.context.candidateFamily === "hole-chain-parallel-main");

const distinctCount = (entry: typeof rejected[number]) => new Set(entry.findings.map((finding) =>
  `${finding.rule}|${finding.objectId ?? ""}|${finding.message}`)).size;
const hasRequiredExamples = (entry: typeof rejected[number]) => {
  const objects = entry.findings.map((finding) => finding.objectId ?? "");
  return objects.includes("wye.fixture-4") &&
    objects.some((id) => id.includes("wall-run.fixture-1") && id.includes("wall-run.fixture-3")) &&
    [4, 5, 6].every((index) => objects.includes(`arm.fixture-4/joist-${index}`));
};
const closestRequired = [...reportedCandidates].filter(hasRequiredExamples).sort((a, b) =>
  distinctCount(a) - distinctCount(b) || a.findings.length - b.findings.length).slice(0, 5);
const closest = (closestRequired.length ? closestRequired : [...reportedCandidates].sort((a, b) =>
  distinctCount(a) - distinctCount(b) || a.findings.length - b.findings.length).slice(0, 5));
const uniqueCandidates = new Map<string, typeof rejected[number]>();
for (const candidate of reportedCandidates) {
  const key = JSON.stringify(candidate.network);
  if (!uniqueCandidates.has(key)) uniqueCandidates.set(key, candidate);
}
const perRuleCandidates = new Map<string, number>();
for (const candidate of uniqueCandidates.values()) for (const rule of new Set(candidate.findings.map((finding) => finding.rule)))
  perRuleCandidates.set(rule, (perRuleCandidates.get(rule) ?? 0) + 1);
const directOrParallelAngleCandidates = [...uniqueCandidates.values()].filter((candidate) =>
  candidate.findings.filter((finding) => finding.rule === "wye branch angle").some((finding) => {
    const fixtureId = finding.objectId?.match(/fixture-[^.:/]+/)?.[0];
    return !fixtureId || !candidate.network.fittings.some((fitting) => fitting.id.startsWith("branch-elbow.") &&
      (fitting.id.includes(`.${fixtureId}.`) || fitting.id.endsWith(`.${fixtureId}`)));
  })).length;
const newFamilyByStage = [...newFamilyCandidates.reduce((counts, candidate) => {
  const key = `${candidate.context.inputVariant ?? "fixed outlets"}|Tier ${candidate.context.tier}|${candidate.context.stage}`;
  const prior = counts.get(key) ?? { candidateCount: 0, byRule: new Map<string, number>() };
  prior.candidateCount++;
  for (const rule of new Set(candidate.findings.map((finding) => finding.rule))) {
    prior.byRule.set(rule, (prior.byRule.get(rule) ?? 0) + 1);
  }
  counts.set(key, prior);
  return counts;
}, new Map<string, { candidateCount: number; byRule: Map<string, number> }>())].map(([stage, value]) => ({
  stage, candidateCount: value.candidateCount,
  byRule: [...value.byRule].map(([rule, candidateCount]) => ({ rule, candidateCount })),
}));
const bestNewFamily = [...newFamilyCandidates].sort((a, b) => distinctCount(a) - distinctCount(b) ||
  a.findings.length - b.findings.length)[0];
await mkdir("findings/phase6", { recursive: true });
await writeFile("findings/phase6/rejected-candidates.json", JSON.stringify({
  head: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
  maxBoxes, resultStatus: result.status, stats: result.stats,
  checkerRejectionSummary: { candidatesChecked: uniqueCandidates.size, candidatesRejected: uniqueCandidates.size,
    byRule: [...perRuleCandidates].map(([rule, candidateCount]) => ({ rule, candidateCount })),
    directOrParallelApproachCandidates: directOrParallelAngleCandidates },
  checkerInvocations: rejected.length, capturedCandidateCount: uniqueCandidates.size,
  allStageCandidates: rejected.length, finalStageCandidates: finalStageCandidates.length,
  tierSearchStats: result.tierSearchStats,
  newFamilyByStage,
  ...(bestNewFamily ? { bestNewFamily: { id: rejected.indexOf(bestNewFamily),
    distinctFindings: distinctCount(bestNewFamily), ...bestNewFamily } } : {}),
  selection: closestRequired.length ? "fewest findings among candidates covering requested examples" : "fewest findings overall",
  rejectedCandidates: closest.map((entry) => ({ id: rejected.indexOf(entry), distinctFindings: distinctCount(entry), ...entry })),
}, null, 2));

const esc = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const line = (a: PortPoint, b: PortPoint, project: (p: PortPoint) => [number, number], color: string, width = 2) => {
  const [x1, y1] = project(a); const [x2, y2] = project(b);
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`;
};
const componentCenter = (network: PortNetwork, id: string): PortPoint | undefined => {
  const pipe = network.pipes.find((entry) => entry.id === id);
  if (pipe) {
    const from = network.ports.find((port) => port.id === pipe.fromPortId)?.point;
    const to = network.ports.find((port) => port.id === pipe.toPortId)?.point;
    if (from && to) return { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, z: (from.z + to.z) / 2 };
  }
  const fitting: NetworkFitting | undefined = network.fittings.find((entry) => entry.id === id);
  if (!fitting) return undefined;
  const points = fitting.ports.map((port) => network.ports.find((candidate) => candidate.id === port.portId)?.point)
    .filter((point): point is PortPoint => !!point);
  return points.length ? points.reduce((sum, point) => ({ x: sum.x + point.x / points.length,
    y: sum.y + point.y / points.length, z: sum.z + point.z / points.length }), { x: 0, y: 0, z: 0 }) : undefined;
};
const markerPoint = (network: PortNetwork, objectId: string | undefined): PortPoint | undefined => {
  if (!objectId) return undefined;
  const ids = [...network.fittings.map((item) => item.id), ...network.pipes.map((item) => item.id)]
    .filter((id) => objectId === id || objectId.startsWith(`${id}/`) || objectId.endsWith(`/${id}`) || objectId.includes(`${id}/`));
  const pipeId = ids.find((id) => network.pipes.some((pipe) => pipe.id === id));
  const memberId = adapted.site.members.find((member) => objectId.includes(member.id))?.id;
  const pipe = pipeId ? network.pipes.find((entry) => entry.id === pipeId) : undefined;
  const member = memberId ? adapted.site.members.find((entry) => entry.id === memberId) : undefined;
  if (pipe && member) {
    const from = network.ports.find((port) => port.id === pipe.fromPortId)?.point;
    const to = network.ports.find((port) => port.id === pipe.toPortId)?.point;
    if (from && to) {
      const extents = (["x", "y", "z"] as const).map((axis) => member.box.max[axis] - member.box.min[axis]);
      const axis = (["x", "y", "z"] as const)[extents.indexOf(Math.min(...extents))];
      const plane = (member.box.min[axis] + member.box.max[axis]) / 2;
      if ((from[axis] - plane) * (to[axis] - plane) <= 0 && Math.abs(to[axis] - from[axis]) > EPS) {
        const t = (plane - from[axis]) / (to[axis] - from[axis]);
        return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t,
          z: from.z + (to.z - from.z) * t };
      }
    }
  }
  return ids.length ? componentCenter(network, ids[0]) : undefined;
};
const networkBounds = (network: PortNetwork, dimension: "top" | "side") => {
  const all = [...network.ports.map((port) => port.point),
    ...adapted.site.members.flatMap((member) => [member.box.min, member.box.max])];
  const xs = all.map((point) => point.x); const ys = all.map((point) => point.y); const zs = all.map((point) => point.z);
  if (dimension === "top") return { minA: Math.min(0, ...xs) - 4, maxA: Math.max(144, ...xs) + 4,
    minB: Math.min(0, ...zs) - 4, maxB: Math.max(216, ...zs) + 4 };
  return { minA: Math.min(0, ...xs) - 4, maxA: Math.max(144, ...xs) + 4,
    minB: Math.min(-12, ...ys) - 1, maxB: Math.max(4, ...ys.filter((y) => y < 10)) + 1 };
};
const drawCandidate = async (entry: typeof rejected[number], index: number, sourceCandidateId: number,
  fileStem = `candidate-${index + 1}`) => {
  await drawNetworkViews(entry.network, adapted.site, entry.findings, `findings/phase6/${fileStem}`,
    `Candidate ${sourceCandidateId} — ${distinctCount(entry)} distinct findings`);
  return;
  const { network, findings } = entry;
  for (const kind of ["top", "side"] as const) {
    const width = 1600, height = 850, pad = 55, plotWidth = 1150;
    const bounds = networkBounds(network, kind);
    const sx = (plotWidth - 2 * pad) / (bounds.maxA - bounds.minA);
    const sy = (height - 2 * pad) / (bounds.maxB - bounds.minB);
    const project = (point: PortPoint): [number, number] => kind === "top"
      ? [pad + (point.x - bounds.minA) * sx, height - pad - (point.z - bounds.minB) * sy]
      : [pad + (point.x - bounds.minA) * sx, height - pad - (point.y - bounds.minB) * sy];
    const parts: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
      `<rect width="100%" height="100%" fill="#fff"/><text x="30" y="30" font-family="sans-serif" font-size="19" font-weight="bold">Candidate ${sourceCandidateId} — ${kind === "top" ? "Top view (x / z)" : "Side view along joists (x / y)"} — ${distinctCount(entry)} distinct findings</text>`];
    const projectRect = (min: PortPoint, max: PortPoint, fill: string, opacity = 0.7) => {
      const a = kind === "top" ? min.x : min.x; const b = kind === "top" ? min.z : min.y;
      const c = kind === "top" ? max.x : max.x; const d = kind === "top" ? max.z : max.y;
      const [x1, y1] = project({ x: a, y: b, z: kind === "top" ? 0 : 0 });
      const [x2, y2] = project({ x: c, y: d, z: kind === "top" ? 0 : 0 });
      parts.push(`<rect x="${Math.min(x1, x2)}" y="${Math.min(y1, y2)}" width="${Math.max(1, Math.abs(x2-x1))}" height="${Math.max(1, Math.abs(y2-y1))}" fill="${fill}" fill-opacity="${opacity}" stroke="#555" stroke-width="1"/>`);
    };
    for (const member of adapted.site.members) {
      if (member.kind === "joist") projectRect(member.box.min, member.box.max, "#969da3", 0.48);
      if (member.kind === "stud" || member.kind === "plate") projectRect(member.box.min, member.box.max, member.kind === "stud" ? "#c5a46d" : "#e1c991", 0.55);
    }
    if (kind === "top") for (const opening of adapted.site.openings.filter((item) => /^hole-[1-4]$/.test(item.id))) {
      const [cx, cy] = project(opening.center); const radius = Math.max(5, opening.diameterIn / 2 * sx);
      parts.push(`<circle cx="${cx}" cy="${cy}" r="${radius}" fill="#f7f7f7" stroke="#111" stroke-width="2"/><text x="${cx+5}" y="${cy-5}" font-family="sans-serif" font-size="13">${opening.id}</text>`);
    }
    for (const pipe of network.pipes) {
      const a = network.ports.find((port) => port.id === pipe.fromPortId)?.point;
      const b = network.ports.find((port) => port.id === pipe.toPortId)?.point;
      if (!a || !b) continue;
      const color = pipe.id.includes("fixture-4") ? "#e66a00" : pipe.id.startsWith("main.") ? "#135eab" : "#4a8878";
      parts.push(line(a, b, project, color, pipe.id.includes("fixture-4") ? 4 : pipe.id.startsWith("main.") ? 5 : 2));
      if (pipe.id.includes("fixture-4")) {
        const [x, y] = project(a); parts.push(`<text x="${x+4}" y="${y-5}" font-family="sans-serif" font-size="12" fill="#a74700">${esc(pipe.id)}</text>`);
      }
    }
    for (const fixture of network.fixtures) {
      const point = network.ports.find((port) => port.id === fixture.drainPortId)?.point;
      if (!point) continue;
      const [x, y] = project(point);
      parts.push(`<circle cx="${x}" cy="${y}" r="5" fill="#111"/><text x="${x+7}" y="${y+14}" font-family="sans-serif" font-size="13">${esc(fixture.id)}</text>`);
    }
    if (kind === "side") {
      const hole = adapted.site.openings.find((opening) => opening.id === "hole-2")!;
      const member = adapted.site.members.find((item) => item.id === hole.memberId)!;
      const radius = 2.375 / 2;
      const legalTop = member.box.max.y - 2 - radius;
      const legalBottom = member.box.min.y + 2 + radius;
      const [hx] = project(hole.center);
      const [topY] = project({ x: hole.center.x, y: legalTop, z: hole.center.z });
      const [bottomY] = project({ x: hole.center.x, y: legalBottom, z: hole.center.z });
      parts.push(`<rect x="${hx-9}" y="${Math.min(topY,bottomY)}" width="18" height="${Math.abs(bottomY-topY)}" fill="#4f8bd2" fill-opacity="0.22" stroke="#2468b4" stroke-dasharray="4 3"/>`);
      parts.push(`<text x="${hx+13}" y="${Math.min(topY,bottomY)+14}" font-family="sans-serif" font-size="12" fill="#15508a">hole-2 legal center range</text>`);
      const start = network.ports.find((port) => port.id === "main.source")?.point;
      const end = network.ports.find((port) => port.id === "main.terminal")?.point;
      if (start && end) {
        const w = existingHoleChainGradeWitness(adapted.site, ["hole-2", "hole-3", "hole-4"], start, end, 2);
        if (w) {
          const [x, yReq] = project({ x: hole.center.x, y: w.requiredFirstCenterlineY, z: hole.center.z });
          const [, yMax] = project({ x: hole.center.x, y: w.maximumFirstCenterlineY, z: hole.center.z });
          parts.push(`<line x1="${x-15}" y1="${yReq}" x2="${x+15}" y2="${yReq}" stroke="#b00020" stroke-width="3"/><text x="${x+20}" y="${yReq}" font-family="sans-serif" font-size="11" fill="#b00020">optimistic lower-bound shortfall ${w.shortfallIn.toFixed(3)} in (not exact)</text>`);
          parts.push(`<line x1="${x-15}" y1="${yMax}" x2="${x+15}" y2="${yMax}" stroke="#2468b4" stroke-width="3"/><text x="${x+20}" y="${yMax+12}" font-family="sans-serif" font-size="12" fill="#15508a">highest legal existing-hole chain center ${w.maximumFirstCenterlineY.toFixed(3)} in</text>`);
          parts.push(`<text x="60" y="${height-63}" font-family="sans-serif" font-size="13" font-weight="bold" fill="#b00020">Exact straight-chain hole-2 shortfall: 0.14723 in (required -4.45693 in; highest legal -4.60417 in)</text>`);
        }
      }
      for (const showerPipe of network.pipes.filter((pipe) => pipe.id.includes("fixture-4") && pipe.service === "drain")) {
        const a = network.ports.find((port) => port.id === showerPipe.fromPortId)?.point;
        const b = network.ports.find((port) => port.id === showerPipe.toPortId)?.point;
        if (a && b && (a.x - hole.center.x) * (b.x - hole.center.x) <= 0 && Math.abs(a.x-b.x)>EPS) {
          const t=(hole.center.x-a.x)/(b.x-a.x); const cross={x:hole.center.x,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t};
          const [cx,cy]=project(cross);
          const moved = network.modifications?.find((modification) => modification.kind === "move-hole" &&
            modification.replacesOpeningId === "hole-2");
          const label = moved?.from && moved.to
            ? `hole-2 moved (${moved.from.z.toFixed(2)} to ${moved.to.z.toFixed(2)} in); crossing y=${cross.y.toFixed(3)} in`
            : `existing hole-2 crossing y=${cross.y.toFixed(3)} in; this candidate moves no hole`;
          parts.push(`<circle cx="${cx}" cy="${cy}" r="8" fill="#fff" stroke="#e66a00" stroke-width="3"/><text x="${cx+13}" y="${cy-8}" font-family="sans-serif" font-size="11" fill="#a74700">${esc(label)}</text>`);
        }
      }
    }
    findings.forEach((finding, index) => {
      const point = markerPoint(network, finding.objectId);
      if (!point) return;
      const [x, y] = project(point);
      const rowY = 54 + index * 14;
      parts.push(`<circle cx="${x}" cy="${y}" r="7" fill="none" stroke="#d00000" stroke-width="3"/><path d="M ${x} ${y} L 1200 ${rowY-3} L 1220 ${rowY-3}" fill="none" stroke="#d00000" stroke-width="1.1"/>`);
      parts.push(`<text x="1230" y="${rowY}" font-family="sans-serif" font-size="10" fill="#b00000">${esc(finding.rule)}${finding.objectId ? ` @${esc(finding.objectId)}` : ""}</text>`);
    });
    parts.push(`<text x="30" y="${height-20}" font-family="sans-serif" font-size="12" fill="#444">Blue: fixed main · orange: shower branch · red: checker findings. Right-side labels are separated and linked to the finding location.</text></svg>`);
    await writeFile(`findings/phase6/${fileStem}-${kind}.svg`, parts.join("\n"));
  }
};
for (let index = 0; index < closest.length; index++)
  await drawCandidate(closest[index], index, rejected.indexOf(closest[index]));
if (bestNewFamily) await drawCandidate(bestNewFamily, closest.length, rejected.indexOf(bestNewFamily), "new-family-best");
console.log(JSON.stringify({ status: result.status, stats: result.stats,
  checkerRejectionSummary: { candidatesChecked: uniqueCandidates.size, candidatesRejected: uniqueCandidates.size,
    byRule: [...perRuleCandidates].map(([rule, candidateCount]) => ({ rule, candidateCount })),
    directOrParallelApproachCandidates: directOrParallelAngleCandidates },
  checkerInvocations: rejected.length, capturedCandidates: uniqueCandidates.size,
  allStageCandidates: rejected.length, finalStageCandidates: finalStageCandidates.length,
  newFamilyByStage,
  bestNewFamily: bestNewFamily ? { sourceCandidateId: rejected.indexOf(bestNewFamily),
    distinctFindings: distinctCount(bestNewFamily), findings: bestNewFamily.findings.map((finding) =>
      `${finding.rule}${finding.objectId ? `@${finding.objectId}` : ""}`),
    modifications: bestNewFamily.network.modifications ?? [] } : undefined,
  selection: closestRequired.length ? "requested examples" : "fewest findings overall",
  closest: closest.map((entry) => ({ sourceCandidateId: rejected.indexOf(entry), distinctFindings: distinctCount(entry),
    findings: entry.findings.map((finding) => `${finding.rule}${finding.objectId ? `@${finding.objectId}` : ""}`) })) }, null, 2));

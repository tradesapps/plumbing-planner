import { mkdir, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import bathroom from "../tests/fixtures/thomas-bathroom-2026-12-08.json";
import type { JobInput } from "../src/job";
import { adaptJobToLane3 } from "../src/lane3/job-input-adapter";
import { existingHoleChainGradeWitness } from "../src/lane3/joist-escape";
import { searchPortNetworks, type PortNetworkSearchInput } from "../src/lane3/port-network-search";
import type { PortNetwork } from "../src/lane3/port-network-checker";
import { drawNetworkViews } from "./lane3-svg";

const maxBoxes = Number(process.env.LANE3_DIAGNOSTIC_BOXES ?? 1000);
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

const drawCandidate = async (entry: typeof rejected[number], index: number, sourceCandidateId: number,
  fileStem = `candidate-${index + 1}`) => drawNetworkViews(entry.network, adapted.site, entry.findings,
  `findings/phase6/${fileStem}`, `Candidate ${sourceCandidateId} — ${distinctCount(entry)} distinct findings`);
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

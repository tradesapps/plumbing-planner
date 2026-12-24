import { PIPE_OD } from "../data/fittings";
import type { JobInput } from "../job";
import type { Member } from "../types";
import { auditFittingSpace } from "./fitting-space";
import { adaptJobToLane3 } from "./job-input-adapter";
import { checkPortNetwork, type PortNetwork, type PortNetworkCheck } from "./port-network-checker";
import type { LoadedLane3Route } from "./route-load";
import type { Lane3Modification, Lane3Opening, Lane3Site } from "./site";

export interface OpeningInspectRow {
  id: string;
  status: "existing" | "proposed";
  memberId: string;
  memberKind: string;
  diameterIn: number;
  center: { x: number; y: number; z: number };
  /** Signed distance from the opening edge to the nearest member face. Negative means breakout. */
  edgeMarginIn: number | null;
  /** Opening diameter minus the outside diameter of the largest pipe through the bore. */
  pipeClearanceIn: number | null;
  spareIn: number | null;
  zeroSpare: boolean;
  breakout: boolean;
  moved: boolean;
  replacesOpeningId?: string;
  moveDistanceIn?: number;
}

export interface Lane3Inspection {
  jobReady: boolean;
  missingInputs: string[];
  site: Lane3Site | null;
  check: PortNetworkCheck | null;
  fittingSpace: ReturnType<typeof auditFittingSpace> | null;
  openings: OpeningInspectRow[];
  modifications: Lane3Modification[];
  selection: LoadedLane3Route["saved"]["selection"] | undefined;
  conversionError: string | null;
  inspectError: string | null;
}

function pipeOd(sizeIn: number): number {
  return PIPE_OD[sizeIn as keyof typeof PIPE_OD] ?? sizeIn;
}

function sisterMember(member: Member, side: -1 | 1, along: "x" | "z"): Member {
  const min = { ...member.box.min };
  const max = { ...member.box.max };
  if (side < 0) {
    min[along] = member.box.min[along] - 1.5;
    max[along] = member.box.min[along];
  } else {
    min[along] = member.box.max[along];
    max[along] = member.box.max[along] + 1.5;
  }
  return {
    ...member,
    id: `${member.id}:sister:${side < 0 ? "negative" : "positive"}`,
    label: `${member.label} sister (${side < 0 ? "-" : "+"}${along})`,
    box: { min, max },
    thicknessIn: 1.5,
  };
}

/** Add priced sister studs so proposed sister bores have a member to sit in. */
export function membersWithModifications(site: Lane3Site, modifications: Lane3Modification[] | undefined): Member[] {
  const members = site.members.map((member) => ({ ...member, box: { min: { ...member.box.min }, max: { ...member.box.max } } }));
  const along = site.wallAlong ?? "x";
  for (const change of modifications ?? []) {
    if (change.kind !== "stud-sister" || !change.memberId || !change.sisterSide) continue;
    const host = members.find((member) => member.id === change.memberId);
    if (!host) continue;
    const sister = sisterMember(host, change.sisterSide, along);
    if (!members.some((member) => member.id === sister.id)) members.push(sister);
  }
  return members;
}

const PLANE_AXES: Array<"x" | "y" | "z"> = ["x", "y", "z"];

/** Signed edge margin from the actual opening center in the plane perpendicular to the bore. */
export function openingEdgeMarginIn(opening: Lane3Opening, member: Member | undefined): number | null {
  if (!member) return null;
  const half = opening.diameterIn / 2;
  let margin = Infinity;
  for (const axis of PLANE_AXES) {
    if (axis === opening.axis) continue;
    const near = opening.center[axis] - member.box.min[axis] - half;
    const far = member.box.max[axis] - opening.center[axis] - half;
    margin = Math.min(margin, near, far);
  }
  return Number.isFinite(margin) ? margin : null;
}

export function openingSpareIn(opening: Lane3Opening, member: Member | undefined): number | null {
  return openingEdgeMarginIn(opening, member);
}

export function openingPipeClearanceIn(opening: Lane3Opening, network: PortNetwork): number | null {
  const pipes = (network.pipes ?? []).filter((pipe) =>
    (pipe.penetrations ?? []).some((penetration) => penetration.openingId === opening.id),
  );
  if (!pipes.length) return null;
  const pipeOdIn = Math.max(...pipes.map((pipe) => pipeOd(pipe.sizeIn)));
  return opening.diameterIn - pipeOdIn;
}

function moveDistance(from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }): number {
  return Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
}

export function inspectOpenings(site: Lane3Site, network: PortNetwork): OpeningInspectRow[] {
  const members = membersWithModifications(site, network.modifications);
  const byId = new Map(members.map((member) => [member.id, member]));
  const moves = (network.modifications ?? []).filter((change) => change.kind === "move-hole" && change.replacesOpeningId);
  const replaced = new Map(moves.map((change) => [change.replacesOpeningId!, change]));
  const movedTo = new Map(moves.map((change) => [change.openingId ?? "", change]));
  const rows: OpeningInspectRow[] = [];
  const push = (opening: Lane3Opening, status: "existing" | "proposed") => {
    const member = byId.get(opening.memberId);
    const edgeMarginIn = openingEdgeMarginIn(opening, member);
    const pipeClearanceIn = openingPipeClearanceIn(opening, network);
    const replacedBy = replaced.get(opening.id);
    const moved = movedTo.get(opening.id);
    const original = opening.id && moved?.replacesOpeningId
      ? site.openings.find((item) => item.id === moved.replacesOpeningId)
      : undefined;
    rows.push({
      id: opening.id,
      status,
      memberId: opening.memberId,
      memberKind: opening.memberKind,
      diameterIn: opening.diameterIn,
      center: { ...opening.center },
      edgeMarginIn,
      pipeClearanceIn,
      spareIn: edgeMarginIn,
      zeroSpare: edgeMarginIn !== null && edgeMarginIn <= 0.05,
      breakout: edgeMarginIn !== null && edgeMarginIn < 0,
      moved: !!replacedBy || !!moved,
      replacesOpeningId: moved?.replacesOpeningId,
      moveDistanceIn: original ? moveDistance(original.center, opening.center) : replacedBy?.amountIn,
    });
  };
  for (const opening of site.openings) push(opening, "existing");
  for (const opening of network.proposedOpenings ?? []) push(opening, "proposed");
  return rows;
}

export function inspectLane3Route(job: JobInput, loaded: LoadedLane3Route): Lane3Inspection {
  const adapted = adaptJobToLane3(job);
  if (adapted.status !== "ready") {
    return {
      jobReady: false,
      missingInputs: adapted.missingInputs,
      site: loaded.siteOverride ?? null,
      check: null,
      fittingSpace: null,
      openings: [],
      modifications: loaded.saved.modifications ?? [],
      selection: loaded.saved.selection,
      conversionError: loaded.conversionError,
      inspectError: `The active job cannot be adapted for Lane 3: ${adapted.missingInputs.join(", ")}`,
    };
  }
  const site = loaded.siteOverride ?? adapted.site;
  const network = loaded.checkerNetwork;
  if (!network) {
    return {
      jobReady: true,
      missingInputs: [],
      site,
      check: null,
      fittingSpace: null,
      openings: inspectOpenings(site, loaded.saved),
      modifications: loaded.saved.modifications ?? [],
      selection: loaded.saved.selection,
      conversionError: loaded.conversionError,
      inspectError: loaded.conversionError,
    };
  }
  try {
    const check = checkPortNetwork(network, site, adapted.project.material);
    const fittingSpace = auditFittingSpace(network, site, adapted.project.material);
    return {
      jobReady: true,
      missingInputs: [],
      site,
      check,
      fittingSpace,
      openings: inspectOpenings(site, network),
      modifications: network.modifications ?? loaded.saved.modifications ?? [],
      selection: loaded.saved.selection,
      conversionError: loaded.conversionError,
      inspectError: null,
    };
  } catch (error) {
    return {
      jobReady: true,
      missingInputs: [],
      site,
      check: null,
      fittingSpace: null,
      openings: inspectOpenings(site, network),
      modifications: network.modifications ?? [],
      selection: loaded.saved.selection,
      conversionError: loaded.conversionError,
      inspectError: error instanceof Error ? error.message : "The checker could not run on this route.",
    };
  }
}

export function pipeOutsideDiameter(sizeIn: number): number {
  return pipeOd(sizeIn);
}

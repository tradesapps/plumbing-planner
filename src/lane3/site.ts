import type { Member, PlannerConstraints, WasherBox, Vec3 } from "../types";

export type Lane3OpeningAxis = "x" | "y" | "z";

export interface Lane3Opening {
  id: string;
  memberId: string;
  memberKind: Member["kind"];
  memberIndex: number;
  center: Vec3;
  diameterIn: number;
  axis: Lane3OpeningAxis;
  status: "existing" | "proposed";
}

export type Lane3ModificationKind =
  | "enlarge-hole"
  | "bracketed-enlarge-hole"
  | "move-hole"
  | "stud-sister"
  | "trim-blocking"
  | "bump-out"
  | "move-outlet"
  | "stud-bore"
  | "plate-bore"
  | "subfloor-bore"
  | "joist-bore";

export interface Lane3Modification {
  id: string;
  kind: Lane3ModificationKind;
  tier: 1 | 2;
  amountIn: number;
  cost: number;
  memberId?: string;
  openingId?: string;
  /** Openings created by one physical change (for example, one bore through a sistered stud pair). */
  openingIds?: string[];
  replacesOpeningId?: string;
  /** Side along `Lane3Site.wallAlong` where the 1.5-inch sister is installed. */
  sisterSide?: -1 | 1;
  fixtureId?: string;
  from?: Vec3;
  to?: Vec3;
  /** Yellow construction allowance that needs field/structural review. */
  yellowLabel?: "metal-bracket" | "wall-bump-out" | "soffit-bump-out";
}

/** Structural context kept beside the physical PortNetwork. */
export interface Lane3Site {
  members: Member[];
  openings: Lane3Opening[];
  /** Project axis parallel to the wall carrying wall-outlet fixtures. */
  wallAlong?: "x" | "z";
  fixtureOutlets: Record<string, "wall" | "floor">;
  /** Trusted JobInput outlet anchors and movement allowances for independent route checks. */
  fixtureOutletPoints?: Record<string, Vec3>;
  fixtureFlexIn?: Record<string, number>;
  washerBoxes: WasherBox[];
  constraints: PlannerConstraints;
  pipeClearanceIn: number;
  holeClearanceIn: number;
  /** Explicit one-change variants selected by the search tier. */
  modifications?: Lane3Modification[];
  /** Member kinds for which the current search tier may propose a new bore. */
  newBoreKinds?: Array<Member["kind"]>;
}

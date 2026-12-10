import type { CostWeights } from "./cost";

/** Inches, Y up, right-handed. Wall length is usually along X. */

export type Nominal = 1.25 | 1.5 | 2 | 3 | 4;
export type Material = "PVC" | "ABS";
export type ProfileId = "upc-wa" | "irc";
export type Service = "drain" | "vent";

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Box {
  min: Vec3;
  max: Vec3;
}

export type MemberKind = "joist" | "stud" | "plate" | "blocking" | "subfloor";

export interface Member {
  id: string;
  kind: MemberKind;
  label: string;
  box: Box;
  /** True for I-joists: do not apply solid-sawn bore limits. */
  engineered: boolean;
  /** Bearing stud or bearing-wall plate. */
  bearing: boolean;
  /** Nominal depth (joist) or stud "depth" (wall thickness), inches. */
  depthIn: number;
  /** Thickness perpendicular to depth, inches. */
  thicknessIn: number;
}

export type JoistKind = "2x8" | "2x10" | "2x12" | "i-joist";
export type StudKind = "2x4" | "2x6";

export interface FloorSpec {
  joistKind: JoistKind;
  /** Used when joistKind is i-joist. Solid-sawn depths come from dressed sizes. */
  iJoistDepthIn: number;
  iJoistFlangeIn: number;
  spacingIn: number;
  /** Joists run parallel to this axis. */
  runAxis: "x" | "z";
  /** Center of the first joist on the axis perpendicular to the run. */
  firstCenterIn: number;
  count: number;
  runStartIn: number;
  runEndIn: number;
  /** Y of the top of the joist. */
  topIn: number;
}

export interface WallSpec {
  studKind: StudKind;
  spacingIn: number;
  along: "x" | "z";
  startIn: number;
  lengthIn: number;
  /** Near face, on the axis perpendicular to `along`. */
  faceIn: number;
  bearing: boolean;
  /** Precut stud length. Plates are added on top of this. */
  studHeightIn: number;
  /**
   * Center of the first stud along `along`.
   * Omitted means the first center is `startIn`, which is how the sample is laid out.
   */
  firstCenterIn?: number;
}

export interface StackSpec {
  size: Nominal;
  /** Position along the wall. */
  alongIn: number;
  /** Override the perpendicular position. Defaults to the wall centerline. */
  perpIn?: number;
  bottomIn: number;
  topIn: number;
}

export interface BlockSpec {
  id: string;
  label: string;
  box: Box;
}

/** One bay of blocking or a strongback. Elevations are fixed to the joist bottom. */
export interface FramingObstacle {
  id: string;
  sourceId: string;
  kind: "blocking" | "strongback";
  label: string;
  /** Center, inches along the joist run. */
  alongIn: number;
  /** Along the joist, inches. */
  thicknessIn: number;
  /** How far the piece rises above the joist bottom, inches. */
  heightFromBottomIn: number;
  /** 0-based bay, between joist `bay` and `bay + 1`. */
  bay: number;
  removable: boolean;
  removed?: boolean;
  box: Box;
}

/**
 * One stud cut out for a pipe. The stud is gone between y0 and y1, a flat header
 * sits on y1, and two short cripples stand under the opening.
 */
export interface StudReframe {
  id: string;
  /** Stud center along the wall, inches. */
  at: number;
  /** Bottom of the opening. The cripples stop here. */
  y0: number;
  /** Top of the opening. The header sits on this. */
  y1: number;
}

/** Authored centerline. Drains flow from points[0] toward the stack. Vents start at the drain connection and run away from it. */
export interface RunSpec {
  id: string;
  name: string;
  service: Service;
  size: Nominal;
  points: Vec3[];
  /**
   * Where trap-arm developed length starts. The weir on a P-trap, or omitted when
   * the arm is measured from points[0] (a water closet flange).
   */
  armFrom?: Vec3;
  /** When set, the optimizer builds alternate polylines for this run. */
  search?: RouteSearch;
  /** Rough-in ends at a stub. The trap is installed under the fixture later. */
  omitTrap?: boolean;
  /** Cleanout tees on this run. The plug faces the room. */
  cleanoutAt?: Vec3[];
  /**
   * auto: only where the code asks. none: leave this run alone.
   * user: keep cleanoutAt, and do not invent another.
   * Omitted means auto.
   */
  cleanout?: "auto" | "none" | "user";
  /** Already in the building. Drawn apart from new work, and the router does not move it. */
  existing?: boolean;
  /** Why a cleanout or a frozen run is here. Shown in the runs list. */
  note?: string;
  /** Why this drain enters its host at 22.5° instead of the preferred 45°. */
  entryLimit?: string;
}

export interface RouteSearch {
  mode: "drain-to-stack" | "vent-to-stack";
  from: Vec3;
  /** Fixed elevation where a drain meets the stack. Vent search may ignore this. */
  joinY: number;
  floodRimIn?: number;
  /**
   * When set, candidates end at this point instead of the vertical building stack.
   * Omitted searches keep the original stack behavior.
   */
  target?: Vec3;
  /** The points are already the route to keep. Candidates are not rebuilt. */
  locked?: boolean;
}

export type FixtureKind =
  | "lavatory"
  | "water-closet"
  | "clothes-washer"
  | "bathtub"
  | "kitchen-sink"
  | "shower"
  | "floor-drain";

/** Where the fixture's drain leaves the room. Floor outlets drop through the subfloor once. */
export type DrainOutlet = "floor" | "wall";

/** Per-fixture override of the job's joist-penetration switch. */
export type JoistChoice = "default" | "allow" | "deny";

export type ExistingMember = "joist" | "stud" | "bottom-plate" | "top-plate" | "subfloor";

/** A hole already drilled. Internal inches. */
export interface ExistingHole {
  id: string;
  member: ExistingMember;
  /** 1-based member number, or 0 when the card names a position instead. */
  index: number;
  center: Vec3;
  diameterIn: number;
}

/** Minimum furring added so a pipe fits the stud cavity. Internal inches. */
export interface BumpOut {
  id: string;
  label: string;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
  depthIn: number;
  lengthIn: number;
  heightIn: number;
}

/** Dashed finish item. Not a run, not a fitting, and not checked as pipe. */
export interface FinishGuide {
  label: string;
  points: Vec3[];
}

export interface WasherBox {
  label: string;
  min: Vec3;
  max: Vec3;
}

export interface FixtureSpec {
  id: string;
  name: string;
  kind: FixtureKind;
  occupancy: "private" | "public";
  drainRunId: string;
  ventRunId?: string;
  /** Developed-length target: where the vent hits this drain. */
  ventTie: Vec3;
  floodRimIn: number;
  /** False when this fixture must not bore a joist. Omitted follows the job switch. */
  allowJoist?: boolean;
  /** Set by the job form. Sample fixtures omit it and use the type's default. */
  outlet?: DrainOutlet;
}

/** Switches the router will not break without saying so. */
export interface PlannerConstraints {
  /** Horizontal floor runs may pass through joists. Off keeps each run in one bay. */
  allowJoistPenetrations: boolean;
  /** Horizontal wall runs may pass through studs and plates. */
  allowStudPenetrations: boolean;
  /** 22.5° (1/16 bend) offsets. Off allows only 90° and 45°. */
  allowSixteenthBends: boolean;
  /** Fur the wall just enough for a pipe that does not fit the stud cavity. */
  allowBumpOut: boolean;
  /**
   * Clear gap from the outside of a vertical pipe to the stud face beside it.
   * The lane router places bay stations at least this far off the stud. Omitted means 1".
   */
  minPipeToStudClearanceIn?: number;
  /**
   * Bottom of a horizontal hole through a stud or the bottom plate, measured
   * above the top of the bottom plate. Never below 1".
   */
  minHoleClearanceAbovePlateIn: number;
  /**
   * Wall-outlet fixtures overridden to a floor outlet drop this far from the
   * finished face to the pipe edge. Omitted means 2 inches.
   */
  floorOutletEdgeIn?: number;
  /**
   * When on, a UPC deviation is reported as a problem. Off, it stays a weighted
   * cost the router may accept.
   */
  strictUpc?: boolean;
  /**
   * How far the outside of a below-floor trap must stay above the joist bottom.
   * 0 means the ceiling-drywall plane, the bottom edge of the joist.
   */
  trapBottomClearanceIn?: number;
  /** Height of an extended cleanout plug above the subfloor. About 3 feet when nothing is in the way. */
  cleanoutAccessIn?: number;
}

/** Knobs the alternatives use. The form leaves them unset and the router picks. */
export interface RouteOptions {
  /** False keeps each fixture on its own drain. */
  shareDrains?: boolean;
  /** Tub or shower trap outlet. 0 is +X, 90 is +Z, off the wall. */
  tubHeading?: "auto" | "wall" | "main" | "away" | number;
  cleanout?: "auto" | "stub" | "riser";
  /** Dry vent turns at the ceiling instead of 6" above the governing flood rim. */
  ventRise?: "low" | "ceiling";
  /** "dry" gives the water closet its own riser off the closet bend instead of a wet vent. */
  wcVent?: "auto" | "dry";
  /**
   * Where the tub drain meets the building drain.
   * own-bay stays on the tub's x until it reaches the main.
   * upstream joins the main ahead of the closet.
   * other-side approaches the closet from downstream.
   */
  tubJoin?: "auto" | "own-bay" | "upstream" | "other-side";
  /** bath: washer alone, lav on the tub's wet vent. one-stack: every fixture enters one wall stack. */
  group?: "auto" | "bath" | "one-stack";
  /** An alternative may bore joists when that is what makes its own idea reach. The pick keeps the plan's per-fixture flags. */
  joistRelief?: boolean;
}

/** Where a below-floor trap sits relative to the joist, and how the bore sits in the depth. */
export interface TrapMargin {
  runId: string;
  name: string;
  /** Outside of the trap U (hub) above the joist bottom plus the clearance. Negative sticks into the ceiling. */
  bottomMarginIn: number;
  /** Wood from the bore edge to the nearer joist face, when the arm bores a joist. */
  boreEdgeIn?: number;
  boreSide?: "top" | "bottom";
  /** Pipe center minus the joist mid-depth. Positive is above the middle. */
  boreOffsetIn?: number;
  limitIn: number;
  status: "pass" | "fail";
}

/** What makes two layouts different: grouping, drop, wet vent, risers, trap heading, cleanout. */
export interface LayoutFacts {
  signature: string;
  summary: string;
  shared: string;
  drop: string;
  wetVent: string;
  risers: string;
  tubHeading: string;
  cleanout: string;
}

export interface PlannerProblem {
  id: string;
  severity: "fail" | "warn" | "deviation" | "info";
  message: string;
  fixtureId?: string;
  sectionId?: string;
}

/** One move the router kept while searching. The list is how a layout was reached. */
export interface RouteMove {
  id: string;
  label: string;
  why: string;
}

export interface FixtureMarker {
  fixtureId: string;
  at: Vec3;
}

export interface Project {
  name: string;
  material: Material;
  profile: ProfileId;
  /** Inches of fall per foot. UPC default is 1/4. */
  slopeInPerFt: number;
  /** Added to outside diameter to size the bored hole. Layout allowance, not a code minimum. */
  holeClearanceIn: number;
  /** Clear gap asked for between the outsides of two pipes. Layout allowance. */
  pipeClearanceIn: number;
  /**
   * Charlotte DC-DWV sizes for the tub or shower trap, the closet bend, and quarter bends.
   * Off keeps the generic 2" trap seal and the pipe-OD-plus-1/2" hub.
   */
  catalogFittings?: boolean;
  subfloorIn: number;
  floor: FloorSpec;
  wall: WallSpec;
  stack: StackSpec;
  blocking: BlockSpec[];
  /**
   * Joist-referenced solids: blocking or a strongback on the joist bottom.
   * A removed piece stays in the list so the amber structural change is visible.
   */
  obstacles?: FramingObstacle[];
  runs: RunSpec[];
  fixtures: FixtureSpec[];
  constraints?: PlannerConstraints;
  /** Fixtures that failed or broke a constraint. Drawn as markers, not as a made-up pipe. */
  markers?: FixtureMarker[];
  existingHoles?: ExistingHole[];
  /**
   * Runs marked existing, with the points the router must put back.
   * A search move may copy the project and edit a run. This puts the existing ones back before the score.
   */
  fixedRuns?: { id: string; name: string; service: Service; size: Nominal; points: Vec3[] }[];
  bumpOuts?: BumpOut[];
  /** Finish-only outlines. The router, the fittings list, and the rules ignore them. */
  guides?: FinishGuide[];
  washerBoxes?: WasherBox[];
  /** UPC deviations the router accepted. Shown in amber unless Strict UPC is on. */
  deviations?: PlannerProblem[];
  /** Moves the search kept, in the order it applied them. */
  routeMoves?: RouteMove[];
  routeOptions?: RouteOptions;
  /** Absent means the built-in costs. A check run sets this to move the plan, not the rules. */
  costWeights?: CostWeights;
  /** Studs the router cut so a pipe crosses the line without an over-limit bore. */
  reframes?: StudReframe[];
  /** Choices the router made while laying out this project. */
  routeChoices?: {
    tubHeadingDeg?: number;
    tubHeading?: string;
    cleanout?: "stub" | "riser";
    /** One line per cleanout the router kept, and why it is there. */
    cleanouts?: { runId: string; why: string; riser: boolean }[];
    /** Trap outlet versus the first trap-arm direction. */
    trapAim?: string;
    /** How far a fixture was slid along the wall, within its flexibility. */
    shifts?: { name: string; inches: number; flexIn: number }[];
    /** Bays where a square penetration added elbows, or could not. */
    square?: string[];
  };
  trapMargins?: TrapMargin[];
  layout?: LayoutFacts;
  /** What the lane router did on this project. Absent when the classic router ran. */
  lane?: LaneReport;
}

/** How the lane router reached this layout. The classic router leaves this off the project. */
export interface LaneReport {
  iterations: number;
  ripups: string[];
  /** Existing hole ids the drains actually passed through. */
  holes: string[];
  ties: { name: string; heightIn: number; bay: string }[];
  wyes: { host: string; branch: string; x: number; y: number; z: number; rollDeg?: number; hostAxis?: Vec3; branchDir?: Vec3 }[];
  /** Constraints the height solver could not meet, used as the rip-up signal. */
  broken: string[];
}

export type DirClass = "H-V" | "V-H" | "H-H" | "V-V";

export interface FittingUse {
  id: string;
  catalogId: string;
  runId: string;
  sizeLabel: string;
  at: Vec3;
  dirClass: DirClass;
  angleDeg: number;
  role: "elbow" | "branch" | "trap" | "flange" | "closet-bend" | "cleanout";
  note: string;
  /** Plain fitting type. Omitted on older records. */
  kind?:
    | "quarter-bend"
    | "long-sweep"
    | "eighth-bend"
    | "sixteenth-bend"
    | "vent-ell"
    | "sanitary-tee"
    | "wye"
    | "combo"
    | "closet-bend"
    | "closet-flange"
    | "p-trap"
    | "reducer"
    | "cleanout"
    | "existing-hole";
  /** Set when the turn has no fitting the active constraints allow. */
  illegal?: boolean;
  /** Set on a tee, wye, or combo. The roll is about the host run. */
  roll?: BranchRoll;
}

/**
 * Roll of a tee, wye, or combo about the host centerline.
 * `rollDeg` is snapped to ±0, 22.5, 45, or 90. Positive is above horizontal.
 * 0 is a side entry. 45 is the branch dropping in from above. 90 is a vertical top entry.
 */
export interface BranchRoll {
  hostAxis: Vec3;
  branchDir: Vec3;
  rollDeg: number;
  riseDeg: number;
  branchDeg: number;
  branchIn: number;
  runUpIn: number;
  runDownIn: number;
  takeoff: "drain" | "vent";
  /** Set when the router could not roll the branch to 45° and used 22.5° instead. */
  limit?: string;
}

export interface Segment {
  id: string;
  runId: string;
  service: Service;
  size: Nominal;
  a: Vec3;
  b: Vec3;
  index: number;
}

export interface BuiltRun {
  spec: RunSpec;
  segments: Segment[];
  fittings: FittingUse[];
  lengthIn: number;
  score: RouteScore;
}

export interface RouteScore {
  holes: number;
  fittings: number;
  lengthIn: number;
  /** Holes dominate, then fittings, then length. */
  score: number;
  hardFails: number;
}

export interface RouteOption {
  id: string;
  label: string;
  manual: boolean;
  points: Vec3[];
  score: RouteScore;
  recommended: boolean;
  bestScore: boolean;
}

export interface RouteComparison {
  runId: string;
  name: string;
  service: Service;
  options: RouteOption[];
}

export type HoleStatus = "pass" | "warn" | "fail" | "deviation";

export interface Hole {
  id: string;
  runId: string;
  segmentId: string;
  memberId: string;
  memberLabel: string;
  memberKind: MemberKind;
  service: Service;
  size: Nominal;
  center: Vec3;
  diameterIn: number;
  /** Signed distance of the hole center above the member mid-depth. */
  offsetFromMidDepthIn: number;
  edgeTopIn: number;
  edgeBottomIn: number;
  edgeNearIn: number;
  edgeFarIn: number;
  /** Position along the member's long axis, from its minimum. */
  alongIn: number;
  status: HoleStatus;
  notes: string[];
}

export interface Crossing {
  id: string;
  aRunId: string;
  bRunId: string;
  aService: Service;
  bService: Service;
  point: Vec3;
  /** Center-to-center distance. */
  centerGapIn: number;
  /** Positive means the outsides clear by this much. Negative is an overlap. */
  surfaceClearanceIn: number;
  /** Which pipe is higher at the crossing. */
  upperRunId: string;
  status: "pass" | "warn" | "fail";
  note: string;
}

export interface SlopeBudget {
  runId: string;
  name: string;
  service: Service;
  lengthIn: number;
  slopeInPerFt: number;
  /**
   * Average of the pieces that are actually drainage.
   * The trap seal and the closet bend's own level leg are left out of this.
   */
  drainageSlopeInPerFt?: number;
  requiredFallIn: number;
  actualFallIn: number;
  /** Extra fall beyond the chosen slope. Negative means the run is flatter than asked. */
  slopeSurplusIn: number;
  /** How much more fall the framing window could still give. */
  marginIn: number;
  highCenterIn: number;
  lowCenterIn: number;
  roomAboveIn: number;
  roomBelowIn: number;
  limitedBy: string;
  status: "pass" | "warn" | "fail";
  /**
   * Flattest horizontal piece that is not the trap seal.
   * The run average can look flatter than this when the level bottom of the U is included.
   */
  worstSegment?: SlopeSegment;
}

/** One horizontal piece of a drain, for the slope check. */
export interface SlopeSegment {
  planIn: number;
  /** Drop along the piece. Negative means the pipe rises. */
  fallIn: number;
  slopeInPerFt: number;
  /** Start of the piece. */
  at: Vec3;
}

export interface PartLine {
  key: string;
  kind: "fitting" | "pipe";
  label: string;
  qty: number;
  unit: string;
  /** Null when no confirmed price exists. */
  unitPrice: number | null;
  extended: number | null;
  priceStatus: "unverified" | "none";
  priceNote: string;
}

export interface PartsList {
  lines: PartLine[];
  /** Sum of unit prices we actually have. Labeled unverified in the UI. */
  referenceSubtotal: number;
  unpricedLines: number;
  pipeFeet: number;
  note: string;
}

export type RuleStatus = "pass" | "fail" | "warn" | "deviation";

/** Payload a later explainer can read. This build does not call a model. */
export interface ExplainRequest {
  kind: "dwv-rule" | "structural-rule";
  ruleId: string;
  section: string;
  status: RuleStatus;
  subjectId: string;
  facts: Record<string, string | number | boolean | null>;
}

export interface RuleHit {
  ruleId: string;
  category: "dwv" | "structural";
  profiles: ProfileId[];
  section: string;
  title: string;
  status: RuleStatus;
  subjectId: string;
  explanation: string;
  inputs: Record<string, string | number | boolean | null>;
  /** True when a number in this check was not confirmed against the adopted text. */
  unverified: boolean;
  explainRequest: ExplainRequest;
}

export interface WcStackLine {
  label: string;
  /** Internal Y. The finished subfloor top is 0, and down is negative. */
  y: number;
  detail: string;
}

export interface WcStackReport {
  lines: WcStackLine[];
  /** Flange center, on the finished floor. The vertical stack is here. */
  inletAt: Vec3;
  /** Where the 3" centerline leaves the closet bend. */
  outletAt: Vec3;
  /** Main centerline at the tie the 2% line is measured against. */
  tieAt: Vec3;
  outletCenterY: number;
  outletInvertY: number;
  /** Catalog A minus the 4" socket. The figure does not letter the radius on its own. */
  radiusIn: number;
  joistTopY: number;
  joistBottomY: number;
  /** Positive when the 3" outside bottom is above the joist bottom. */
  outletClearanceIn: number;
  /** Positive when a true 2% arrival is still above the main centerline. */
  marginIn: number;
  /** How far below the main the 2% line arrives. Zero when marginIn is positive. */
  shortfallIn: number;
  planIn: number;
  requiredCenterY: number;
  mainCenterY: number;
  /** Plan gap from the run's end to the main. Zero when the run reaches the tie. */
  tieGapIn: number;
  note: string;
}

export interface Analysis {
  project: Project;
  members: Member[];
  built: BuiltRun[];
  holes: Hole[];
  crossings: Crossing[];
  budgets: SlopeBudget[];
  comparisons: RouteComparison[];
  /** Polylines for non-manual options worth drawing faintly. */
  ghosts: { runId: string; label: string; points: Vec3[] }[];
  parts: PartsList;
  rules: RuleHit[];
  /** Present when catalog fittings are on and the job has a water closet. */
  wcStack?: WcStackReport;
  misalignment: {
    stackAlongIn: number;
    studBayCenterIn: number;
    joistBayCenterIn: number;
    offsetIn: number;
  };
}

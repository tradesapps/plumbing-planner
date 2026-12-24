import { catalogTrap, sizeRow, socketDepth } from "../data/fittings";
import type { Material, Nominal } from "../types";
import type { NetworkFitting, NetworkPipe, PortNetwork, PortPoint } from "./port-network-checker";

const EPS = 1e-6;
/** Horizontal legs may carry a small drain/vent grade and still use a catalog bend. */
const GRADED_AXIS_Y = 1 / 24;
const CATALOG_ANGLE_TOL_DEG = 2.5;

/** Minimum exposed pipe left between fitting hub faces after makeup. */
export const MIN_PHYSICAL_STUB_IN = 0.25;

export function wyeRow(run: number, branch: number, material: Material = "ABS") {
  return run === branch ? sizeRow("wye", String(run), material)
    : sizeRow("wye-reducing", `${run}x${branch}`, material);
}

export function ventBendFace(part: string, size: number, material: Material) {
  const stop = sizeRow(part, String(size), material)?.centerToEnd;
  return stop === undefined ? undefined : stop + socketDepth(size as Nominal, material);
}

export function ventTeeFace(body: number, pipe: number, leg: "run" | "branch", material: Material) {
  const row = sizeRow("san-tee", String(body), material);
  if (!row?.run || !row.branch) return undefined;
  const stop = leg === "branch" ? row.branch : Math.max(row.branch, row.run - row.branch);
  const extra = pipe < body ? sizeRow("bushing", `${body}x${pipe}`, material)?.letters?.c : 0;
  if (extra === undefined) return undefined;
  return stop + Math.max(socketDepth(body as Nominal, material), extra + socketDepth(pipe as Nominal, material));
}

export function fittingTurnAngle(a: PortPoint, b: PortPoint, plan: boolean) {
  const ay = plan ? 0 : a.y, by = plan ? 0 : b.y;
  const cosine = -(a.x * b.x + ay * by + a.z * b.z) /
    (Math.hypot(a.x, ay, a.z) * Math.hypot(b.x, by, b.z));
  return Math.acos(Math.max(-1, Math.min(1, cosine))) * 180 / Math.PI;
}

export interface CatalogElbowBend {
  degrees: number;
  nominalDegrees: number;
  part?: string;
}

/** Shared catalog-bend resolution for the checker and fitting-space audit.
 * `degrees` stays the actual spatial angle; `nominalDegrees` absorbs grade. */
export function resolveCatalogElbowBend(aAxis: PortPoint, bAxis: PortPoint, air: boolean): CatalogElbowBend {
  const degrees = fittingTurnAngle(aAxis, bAxis, false);
  const graded = (axis: PortPoint) => Math.abs(axis.y) <= GRADED_AXIS_Y + EPS;
  const vertical = (axis: PortPoint) => Math.hypot(axis.x, axis.z) < 1e-3;
  const nominalDegrees = graded(aAxis) && graded(bAxis) ? fittingTurnAngle(aAxis, bAxis, true)
    : (vertical(aAxis) && graded(bAxis)) || (vertical(bAxis) && graded(aAxis)) ? 90 : degrees;
  const near = (value: number, target: number) => Math.abs(value - target) <= CATALOG_ANGLE_TOL_DEG;
  const part = near(nominalDegrees, 22.5) ? "sixteenth-bend"
    : near(nominalDegrees, 45) ? "eighth-bend"
    : near(nominalDegrees, 90) ? air ? "vent-ell"
    : vertical(bAxis) ? "quarter-bend" : vertical(aAxis) ? "long-sweep" : undefined : undefined;
  return { degrees, nominalDegrees, part };
}

export interface FittingFaceModel {
  faces: Map<string, number | undefined>;
  mate: Map<string, string>;
  unmatchedElbows: string[];
  unmatchedTraps: string[];
}

/** Catalog center-to-hub-face lengths keyed by fitting port. Shared by the
 * fitting-space audit and the independent checker so makeup lengths cannot drift. */
export function fittingHubFaces(network: PortNetwork, material: Material = "ABS"): FittingFaceModel {
  const ports = new Map(network.ports.map((port) => [port.id, port]));
  const mate = new Map<string, string>();
  for (const { aPortId: a, bPortId: b } of network.connections) {
    mate.set(a, b);
    mate.set(b, a);
  }
  const pipes = new Map(network.pipes.flatMap((pipe) => [pipe.fromPortId, pipe.toPortId].map((id) => [id, pipe] as const)));
  const faces = new Map<string, number | undefined>();
  const unmatchedElbows: string[] = [];
  const unmatchedTraps: string[] = [];
  for (const fitting of network.fittings) {
    const { id, type } = fitting;
    const ends = fitting.ports.map(({ role, portId }) => {
      faces.set(portId, undefined);
      return { role, portId, axis: ports.get(portId)?.axis, pipe: pipes.get(mate.get(portId) ?? "") };
    });
    const at = (role: string) => ends.find((end) => end.role === role);
    const size = ends.find((end) => end.pipe)?.pipe?.sizeIn;
    if (!size) continue;
    if (type === "elbow") {
      const a = at("in");
      const b = at("out");
      if (!a?.axis || !b?.axis) continue;
      const air = ends.some((end) => end.pipe?.service === "dry-vent");
      const { part } = resolveCatalogElbowBend(a.axis, b.axis, air);
      if (!part) unmatchedElbows.push(id);
      else for (const end of ends) {
        faces.set(end.portId, air
          ? ventBendFace(part, size, material) : sizeRow(part, String(size), material)?.centerToEnd);
      }
    } else if (type === "p-trap") {
      const trap = catalogTrap(size as Nominal, material);
      const outlet = at("out");
      if (!trap || !outlet?.axis || Math.abs(outlet.axis.y) > 1 / 48 + EPS) {
        unmatchedTraps.push(id);
        continue;
      }
      const inlet = at("in");
      if (!inlet) continue;
      faces.set(inlet.portId, trap.inletToBottom - trap.outletToBottom);
      faces.set(outlet.portId, trap.inletToOutletFace);
    } else {
      assignBranchFaces(fitting, ends, at, faces, material);
    }
  }
  return { faces, mate, unmatchedElbows, unmatchedTraps };
}

function assignBranchFaces(
  fitting: NetworkFitting,
  ends: Array<{ role: string; portId: string; pipe?: NetworkPipe }>,
  at: (role: string) => { role: string; portId: string; pipe?: NetworkPipe } | undefined,
  faces: Map<string, number | undefined>,
  material: Material,
) {
  const type = fitting.type;
  const takeoff = type === "vent-takeoff";
  const upstream = at(takeoff ? "drain-in" : "run-in");
  const downstream = at(takeoff ? "drain-out" : "run-out");
  const branch = at(takeoff ? "vent" : "branch-in");
  if (!upstream || !downstream || !branch) return;
  const run = downstream.pipe?.sizeIn ?? upstream.pipe?.sizeIn;
  const side = branch.pipe?.sizeIn;
  if (!run || !side) return;
  if (type === "tee") {
    const body = Math.max(...ends.map((end) => end.pipe?.sizeIn ?? 0));
    for (const end of ends) {
      if (end.pipe) faces.set(end.portId, ventTeeFace(body, end.pipe.sizeIn, end === branch ? "branch" : "run", material));
    }
    return;
  }
  const row = type === "wye" ? wyeRow(run, side, material)
    : run === side ? sizeRow("san-tee", String(run), material)
    : sizeRow("san-tee-reducing", `${run}x${side}`, material);
  faces.set(upstream.portId, row?.runUp ?? row?.run);
  faces.set(downstream.portId, row?.runDown ?? row?.run);
  faces.set(branch.portId, row?.branch);
}

export interface PipeMakeup {
  pipeId: string;
  sizeIn: number;
  lengthIn: number;
  fromFaceIn: number | undefined;
  toFaceIn: number | undefined;
  gapIn: number | null;
  fromFittingId?: string;
  toFittingId?: string;
}

export function measurePipeMakeups(network: PortNetwork, material: Material = "ABS"): PipeMakeup[] {
  const ports = new Map(network.ports.map((port) => [port.id, port]));
  const { faces, mate } = fittingHubFaces(network, material);
  const fittingByPort = new Map<string, string>();
  for (const fitting of network.fittings) {
    for (const entry of fitting.ports) fittingByPort.set(entry.portId, fitting.id);
  }
  return network.pipes.map((pipe) => {
    const a = ports.get(pipe.fromPortId)?.point;
    const b = ports.get(pipe.toPortId)?.point;
    const lengthIn = a && b ? Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) : 0;
    const fromMate = mate.get(pipe.fromPortId);
    const toMate = mate.get(pipe.toPortId);
    const fromFaceIn = fromMate && faces.has(fromMate) ? faces.get(fromMate) : 0;
    const toFaceIn = toMate && faces.has(toMate) ? faces.get(toMate) : 0;
    const gapIn = fromFaceIn === undefined || toFaceIn === undefined ||
      !sizeRow("coupling", String(pipe.sizeIn), material)
      ? null : lengthIn - fromFaceIn - toFaceIn;
    return {
      pipeId: pipe.id,
      sizeIn: pipe.sizeIn,
      lengthIn,
      fromFaceIn,
      toFaceIn,
      gapIn,
      fromFittingId: fromMate ? fittingByPort.get(fromMate) : undefined,
      toFittingId: toMate ? fittingByPort.get(toMate) : undefined,
    };
  });
}

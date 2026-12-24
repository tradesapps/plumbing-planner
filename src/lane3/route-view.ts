import type { PortNetwork } from "./port-network-checker";
import type { Vec3 } from "../types";
import { isFinitePoint } from "./viewer-coords";

export interface WallStackView {
  points: Vec3[];
  eye: Vec3;
  target: Vec3;
  sizeIn: number;
  zIn: number;
  label: string;
}

export function formatPipeSize(sizeIn: number): string {
  if (Math.abs(sizeIn - 1.25) < 1e-9) return "1¼";
  if (Math.abs(sizeIn - 1.5) < 1e-9) return "1½";
  return String(sizeIn);
}

function mateMap(network: PortNetwork): Map<string, string> {
  const mate = new Map<string, string>();
  for (const connection of network.connections ?? []) {
    if (!connection?.aPortId || !connection?.bPortId) continue;
    mate.set(connection.aPortId, connection.bPortId);
    mate.set(connection.bPortId, connection.aPortId);
  }
  return mate;
}

/** Pipe sizes joined to a fitting through `connections`, not by matching port ids. */
export function connectedPipeSizes(network: PortNetwork, fitting: PortNetwork["fittings"][number]): number[] {
  const pipeByEnd = new Map<string, PortNetwork["pipes"][number]>();
  for (const pipe of network.pipes ?? []) {
    if (!pipe) continue;
    pipeByEnd.set(pipe.fromPortId, pipe);
    pipeByEnd.set(pipe.toPortId, pipe);
  }
  const mate = mateMap(network);
  const sizes: number[] = [];
  for (const port of fitting.ports ?? []) {
    const other = mate.get(port.portId);
    const pipe = (other ? pipeByEnd.get(other) : undefined) ?? pipeByEnd.get(port.portId);
    if (pipe && Number.isFinite(pipe.sizeIn)) sizes.push(pipe.sizeIn);
  }
  return sizes;
}

/** One schematic marker uses the largest pipe joined to that fitting. */
export function schematicFittingSizeIn(network: PortNetwork, fitting: PortNetwork["fittings"][number]): number {
  const sizes = connectedPipeSizes(network, fitting);
  return sizes.length ? Math.max(...sizes) : 2;
}

export function schematicFittingSizes(network: PortNetwork): Record<string, number> {
  const sizes: Record<string, number> = {};
  for (const fitting of network.fittings ?? []) {
    if (!fitting?.id) continue;
    sizes[fitting.id] = schematicFittingSizeIn(network, fitting);
  }
  return sizes;
}

function stackPipes(network: PortNetwork): PortNetwork["pipes"] {
  const named = (network.pipes ?? []).filter((pipe) =>
    pipe.id.startsWith("air-stack") || pipe.id.includes("vent-stack") || pipe.id.startsWith("stack."),
  );
  if (named.length) return named;
  return (network.pipes ?? []).filter((pipe) =>
    (pipe.penetrations ?? []).some((penetration) => penetration.openingId.startsWith("existing-stack")),
  );
}

function stackRise(pipes: PortNetwork["pipes"]): PortNetwork["pipes"][number] | undefined {
  return pipes.find((pipe) => pipe.id === "air-stack-rise" || pipe.id.endsWith(".top") || pipe.id.includes("stack-rise"))
    ?? pipes[0];
}

export function stackLabelFromRoute(network: PortNetwork): { sizeIn: number; zIn: number; label: string } {
  const pipes = stackPipes(network);
  const rise = stackRise(pipes);
  const sizeIn = rise?.sizeIn ?? 2;
  const ports = new Map((network.ports ?? []).map((port) => [port.id, port]));
  const ends = rise
    ? [ports.get(rise.fromPortId)?.point, ports.get(rise.toPortId)?.point].filter(isFinitePoint)
    : [];
  const zIn = ends.length ? ends.reduce((sum, point) => sum + point.z, 0) / ends.length : 0;
  const zLabel = Number.isInteger(zIn) ? String(zIn) : zIn.toFixed(2);
  return { sizeIn, zIn, label: `${formatPipeSize(sizeIn)}" stack  z=${zLabel}"` };
}

export function wallStackView(network: PortNetwork | null | undefined): WallStackView {
  const empty: WallStackView = {
    points: [],
    eye: { x: 34, y: 38, z: 118 },
    target: { x: 0, y: 50, z: 0 },
    sizeIn: 2,
    zIn: 0,
    label: '2" stack  z=0"',
  };
  if (!network) return empty;
  const ports = new Map((network.ports ?? []).filter((port) => port && isFinitePoint(port.point)).map((port) => [port.id, port]));
  const pipes = stackPipes(network);
  const points: Vec3[] = [];
  for (const pipe of pipes) {
    const from = ports.get(pipe.fromPortId)?.point;
    const to = ports.get(pipe.toPortId)?.point;
    if (isFinitePoint(from)) points.push(from);
    if (isFinitePoint(to)) points.push(to);
  }
  if (!points.length) {
    for (const port of ports.values()) {
      if (Math.abs(port.point.z) < 1.2 || port.id.includes("stack")) points.push(port.point);
    }
  }
  const label = stackLabelFromRoute(network);
  if (!points.length) return { ...empty, ...label };
  const mid = {
    x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
    y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
    z: points.reduce((sum, point) => sum + point.z, 0) / points.length,
  };
  return {
    points,
    eye: { x: mid.x + 34, y: mid.y - 12, z: mid.z + 118 },
    target: { x: mid.x, y: mid.y, z: mid.z },
    sizeIn: label.sizeIn,
    zIn: label.zIn,
    label: label.label,
  };
}

export function shiftNetworkX(network: PortNetwork, dx: number): PortNetwork {
  return {
    ...network,
    ports: network.ports.map((port) => ({ ...port, point: { ...port.point, x: port.point.x + dx } })),
  };
}

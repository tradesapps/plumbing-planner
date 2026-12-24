import * as THREE from "three";
import { disp, type Frame } from "./scene";
import type { Member, Vec3 } from "./types";
import { pipeOutsideDiameter, membersWithModifications } from "./lane3/route-inspect";
import type { PortNetwork } from "./lane3/port-network-checker";
import type { LoadedLane3Route } from "./lane3/route-load";
import { schematicFittingSizeIn, stackLabelFromRoute } from "./lane3/route-view";
import type { Lane3Opening, Lane3Site } from "./lane3/site";
import { isFinitePoint } from "./lane3/viewer-coords";

const WOOD: Record<Member["kind"], number> = {
  joist: 0xc4a06a,
  stud: 0xe6d3ad,
  plate: 0x9a7448,
  blocking: 0x6f4e32,
  subfloor: 0xf4efe6,
};

export const LANE3_PIPE_COLORS = {
  drain: 0x3f3a34,
  dryVent: 0x2f6f9f,
  supplemental: 0x0f766e,
  existing: 0x3d4650,
} as const;

export interface Lane3DrawModel {
  site: Lane3Site;
  route: LoadedLane3Route;
  floorOpacity?: number;
}

export function lane3Frame(site: Lane3Site, network: PortNetwork): Frame {
  let minX = 0;
  let maxX = 12;
  let minY = 0;
  let maxY = 12;
  let minZ = 0;
  let maxZ = 12;
  const take = (point: Vec3) => {
    const shown = disp(point);
    minX = Math.min(minX, shown.x);
    maxX = Math.max(maxX, shown.x);
    minY = Math.min(minY, shown.y);
    maxY = Math.max(maxY, shown.y);
    minZ = Math.min(minZ, shown.z);
    maxZ = Math.max(maxZ, shown.z);
  };
  for (const member of membersWithModifications(site, network.modifications)) {
    take(member.box.min);
    take(member.box.max);
  }
  for (const port of network.ports) if (isFinitePoint(port.point)) take(port.point);
  for (const opening of [...site.openings, ...(network.proposedOpenings ?? [])]) {
    if (isFinitePoint(opening.center)) take(opening.center);
  }
  const span = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 48);
  return {
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
    cz: (minZ + maxZ) / 2,
    span,
    minX,
    maxX,
    minY,
    maxY,
    floorZ: 0,
  };
}

export function drawLane3Scene(root: THREE.Group, model: Lane3DrawModel): void {
  const network = model.route.network;
  const members = membersWithModifications(model.site, network.modifications);
  const floorOpacity = model.floorOpacity ?? 0.22;
  for (const member of members) {
    if (member.kind === "subfloor") continue;
    const sister = member.id.includes(":sister:");
    addBox(root, member, sister ? 0xd97706 : WOOD[member.kind], member.kind === "joist" ? 0.78 : sister ? 0.95 : 1);
  }
  const slab = members.find((member) => member.kind === "subfloor");
  if (slab) addBox(root, slab, WOOD.subfloor, floorOpacity, true);

  const ports = new Map((network.ports ?? []).filter((port) => port && typeof port.id === "string").map((port) => [port.id, port]));
  const supplemental = new Set(network.supplementalVentPipeIds ?? []);
  const stackLabel = stackLabelFromRoute(network);
  for (const pipe of model.route.saved.pipes ?? []) {
    if (!pipe) continue;
    const from = ports.get(pipe.fromPortId)?.point;
    const to = ports.get(pipe.toPortId)?.point;
    if (!isFinitePoint(from) || !isFinitePoint(to)) continue;
    const radius = pipeOutsideDiameter(pipe.sizeIn) / 2;
    const stack = pipe.id.startsWith("air-stack") || pipe.id.includes("vent-stack");
    const existing = pipe.id.startsWith("main.") || stack;
    const shared = pipe.supplementalVent === true || pipe.service === "wet-vent" || supplemental.has(pipe.id);
    const color = stack
      ? 0x4b6b88
      : existing
      ? LANE3_PIPE_COLORS.existing
      : shared
        ? LANE3_PIPE_COLORS.supplemental
        : pipe.service === "dry-vent"
          ? LANE3_PIPE_COLORS.dryVent
          : LANE3_PIPE_COLORS.drain;
    const mesh = cylinder(from, to, radius, color, existing ? 0.96 : 1);
    mesh.userData.pipeId = pipe.id;
    root.add(mesh);
    if (shared) {
      const sleeve = cylinder(from, to, radius + 0.18, 0x5eead4, 0.28);
      root.add(sleeve);
    }
    if (stack && Math.abs((from.z + to.z) / 2 - stackLabel.zIn) < 0.6) {
      const tag = sprite(stackLabel.label, "#e5e7eb");
      tag.scale.multiplyScalar(1.35);
      tag.position.copy(disp({ x: (from.x + to.x) / 2 + 8, y: (from.y + to.y) / 2, z: (from.z + to.z) / 2 + 4 }));
      tag.userData.stackLabel = stackLabel.label;
      root.add(tag);
    }
  }

  for (const fitting of network.fittings ?? []) {
    if (!fitting || !Array.isArray(fitting.ports)) continue;
    const points = fitting.ports
      .map((port) => ports.get(port.portId)?.point)
      .filter((point): point is Vec3 => isFinitePoint(point));
    if (!points.length) continue;
    const at = {
      x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
      y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
      z: points.reduce((sum, point) => sum + point.z, 0) / points.length,
    };
    const sizeIn = schematicFittingSizeIn(network, fitting);
    const radius = pipeOutsideDiameter(sizeIn) / 2;
    const marker = fittingMesh(fitting.type, at, radius);
    marker.userData.fittingId = fitting.id;
    marker.userData.sizeIn = sizeIn;
    marker.userData.schematic = true;
    root.add(marker);
  }

  const membersById = new Map(members.map((member) => [member.id, member]));
  const replaced = new Map(
    (network.modifications ?? [])
      .filter((change) => change.kind === "move-hole" && change.replacesOpeningId)
      .map((change) => [change.replacesOpeningId!, change]),
  );
  for (const opening of model.site.openings) {
    drawOpening(root, opening, "existing", replaced.has(opening.id), membersById.get(opening.memberId));
  }
  for (const opening of network.proposedOpenings ?? []) {
    drawOpening(root, opening, "proposed", false, membersById.get(opening.memberId));
  }
  for (const change of network.modifications ?? []) {
    if (change.kind === "move-hole" && change.from && change.to && isFinitePoint(change.from) && isFinitePoint(change.to)) {
      drawMoveConnector(root, change.from, change.to, change.amountIn);
    }
    if (change.kind === "bump-out" && change.from && change.to && isFinitePoint(change.from) && isFinitePoint(change.to)) {
      addBoundsBox(root, change.from, change.to, 0xd97706, 0.38);
    }
  }
}

function addBox(root: THREE.Group, member: Member, color: number, opacity: number, transparent = opacity < 1): void {
  const dx = member.box.max.x - member.box.min.x;
  const dy = member.box.max.y - member.box.min.y;
  const dz = member.box.max.z - member.box.min.z;
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(Math.max(dx, 0.2), Math.max(dz, 0.2), Math.max(dy, 0.2)),
    new THREE.MeshStandardMaterial({
      color,
      roughness: 0.82,
      metalness: 0.02,
      transparent: transparent || opacity < 1,
      opacity,
      depthWrite: opacity >= 0.95,
    }),
  );
  mesh.position.copy(disp({
    x: member.box.min.x + dx / 2,
    y: member.box.min.y + dy / 2,
    z: member.box.min.z + dz / 2,
  }));
  mesh.userData.memberId = member.id;
  root.add(mesh);
}

function addBoundsBox(root: THREE.Group, from: Vec3, to: Vec3, color: number, opacity: number): void {
  const min = { x: Math.min(from.x, to.x), y: Math.min(from.y, to.y), z: Math.min(from.z, to.z) };
  const max = { x: Math.max(from.x, to.x), y: Math.max(from.y, to.y), z: Math.max(from.z, to.z) };
  addBox(root, {
    id: "bump-out",
    kind: "blocking",
    label: "bump-out",
    box: { min, max },
    engineered: false,
    bearing: false,
    depthIn: max.y - min.y,
    thicknessIn: max.x - min.x,
  }, color, opacity, true);
}

function drawOpening(
  root: THREE.Group,
  opening: Lane3Opening,
  status: "existing" | "proposed",
  movedFrom: boolean,
  member: Member | undefined,
): void {
  if (!isFinitePoint(opening.center)) return;
  const radius = Math.max(opening.diameterIn / 2, 0.45);
  const color = status === "existing" ? (movedFrom ? 0x9ca3af : 0x4b5563) : 0xf59e0b;
  const thickness = member
    ? Math.max(member.box.max[opening.axis] - member.box.min[opening.axis], 0.6)
    : 1.5;
  const length = thickness + (status === "proposed" ? 1.6 : 1.1);
  const bore = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, length, 20),
    new THREE.MeshStandardMaterial({
      color,
      roughness: 0.35,
      metalness: 0.05,
      emissive: color,
      emissiveIntensity: status === "proposed" ? 0.35 : 0.18,
      transparent: true,
      opacity: status === "proposed" ? 0.92 : 0.88,
    }),
  );
  bore.position.copy(disp(opening.center));
  orientCylinder(bore, opening.axis);
  bore.userData.openingId = opening.id;
  root.add(bore);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(status === "proposed" ? radius + 0.45 : radius + 0.15, status === "proposed" ? 0.28 : 0.2, 8, 28),
    new THREE.MeshStandardMaterial({
      color: status === "proposed" ? 0xfde68a : movedFrom ? 0xe5e7eb : 0xd1d5db,
      roughness: 0.3,
      emissive: color,
      emissiveIntensity: 0.4,
    }),
  );
  ring.position.copy(disp(opening.center));
  orientRing(ring, opening.axis);
  root.add(ring);
}

/** CylinderGeometry is Y-up in Three.js. Internal X stays X, internal Y becomes Three Z, internal Z becomes Three Y. */
function orientCylinder(mesh: THREE.Object3D, axis: "x" | "y" | "z"): void {
  if (axis === "x") mesh.rotation.z = Math.PI / 2;
  else if (axis === "y") mesh.rotation.x = Math.PI / 2;
}

function orientRing(mesh: THREE.Object3D, axis: "x" | "y" | "z"): void {
  if (axis === "x") mesh.rotation.y = Math.PI / 2;
  else if (axis === "z") mesh.rotation.x = Math.PI / 2;
}

function drawMoveConnector(root: THREE.Group, from: Vec3, to: Vec3, amountIn: number): void {
  const start = disp(from);
  const end = disp(to);
  const direction = end.clone().sub(start);
  const length = Math.max(direction.length(), 0.2);
  const shaft = cylinder(from, to, 0.28, 0xdc2626, 1);
  root.add(shaft);
  root.add(new THREE.ArrowHelper(direction.clone().normalize(), start, length, 0xef4444, Math.min(3.6, length * 0.28), 2.2));
  const tag = sprite(`moved ${Number.isFinite(amountIn) ? amountIn.toFixed(2) : "—"}"`, "#fecaca");
  tag.position.copy(start).add(end).multiplyScalar(0.5);
  tag.position.x += 7;
  tag.position.y += 3;
  root.add(tag);
}

function fittingMesh(kind: string, at: Vec3, radius: number): THREE.Object3D {
  const color = 0xd7a441;
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.15 });
  let mesh: THREE.Object3D;
  if (kind === "p-trap") mesh = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.7, radius * 0.45, 10, 16, Math.PI), material);
  else if (kind === "wye" || kind === "tee" || kind === "vent-takeoff") mesh = new THREE.Mesh(new THREE.OctahedronGeometry(radius + 0.7, 0), material);
  else mesh = new THREE.Mesh(new THREE.SphereGeometry(radius + 0.4, 14, 10), material);
  mesh.position.copy(disp(at));
  mesh.userData.fitting = kind;
  mesh.userData.schematic = true;
  return mesh;
}

function cylinder(a: Vec3, b: Vec3, radius: number, color: number, opacity: number): THREE.Mesh {
  const start = disp(a);
  const end = disp(b);
  const direction = end.clone().sub(start);
  const length = Math.max(direction.length(), 0.05);
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, length, 18),
    new THREE.MeshStandardMaterial({
      color,
      roughness: 0.42,
      metalness: 0.08,
      transparent: opacity < 1,
      opacity,
    }),
  );
  mesh.position.copy(start).add(end).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  return mesh;
}

function sprite(text: string, color: string): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 96;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.Sprite();
  ctx.fillStyle = "rgba(28, 24, 20, 0.82)";
  ctx.fillRect(4, 22, 312, 52);
  ctx.fillStyle = color;
  ctx.font = "bold 36px sans-serif";
  ctx.fillText(text, 16, 60);
  const material = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthTest: false });
  const mesh = new THREE.Sprite(material);
  mesh.scale.set(10, 3, 1);
  return mesh;
}

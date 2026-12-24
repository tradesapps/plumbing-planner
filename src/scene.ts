import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { PIPE_OD } from "./data/fittings";
import { joistCenters, studCenters, wallThickness } from "./framing";
import { add, mul, segmentProximity, v } from "./geom";
import { defaultOutlet, subfloorCrossings, underWall } from "./openings";
import type { Analysis, BranchRoll, Project, Nominal, Vec3 } from "./types";
import { subfloorTopIn } from "./units";
import type { PortNetwork, PortNetworkFinding } from "./lane3/port-network-checker";
import { observeViewportResize, viewportCssSize } from "./viewport-resize";

const WOOD = {
  joist: 0xc4a06a,
  stud: 0xe6d3ad,
  plate: 0x9a7448,
  blocking: 0x6f4e32,
  subfloor: 0xf4efe6,
};

export interface Frame {
  cx: number;
  cy: number;
  cz: number;
  span: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  floorZ: number;
}

/** Internal Y-up inches to on-screen Z-up inches. CAD Y is the plan depth. */
export function disp(point: Vec3): THREE.Vector3 {
  return new THREE.Vector3(point.x, point.z, point.y);
}

/** A thin plate on the room face when the bore is inside 1-1/4" or past the 60% stud limit. */
function drawNailPlates(root: THREE.Group, analysis: Analysis): void {
  for (const hole of analysis.holes) {
    if (hole.memberKind !== "stud" && hole.memberKind !== "plate") continue;
    const edge = Math.min(hole.edgeNearIn, hole.edgeFarIn);
    if (edge >= 1.25 && hole.status !== "deviation") continue;
    if (edge < -0.2) continue;
    const member = analysis.members.find((item) => item.id === hole.memberId);
    if (!member) continue;
    const width = Math.max(hole.diameterIn + 1.5, 2.5);
    const height = Math.max(hole.diameterIn + 1.5, 3);
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(width, 0.07, height),
      new THREE.MeshStandardMaterial({ color: 0xc5ccd4, metalness: 0.75, roughness: 0.3 }),
    );
    plate.position.copy(disp({ x: hole.center.x, y: hole.center.y, z: member.box.max.z + 0.04 }));
    root.add(plate);
  }
}

export const ANNOTATIONS_KEY = "dwv-annotations";

/** A missing value, and any value other than "0", leaves the helper overlays on. */
export function annotationsShown(stored: string | null): boolean {
  return stored !== "0";
}

export class Viewer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  private readonly root = new THREE.Group();
  private frame = 0;
  private analysis: Analysis | null = null;
  private bounds: Frame = { cx: 72, cy: 12, cz: 20, span: 160, minX: 0, maxX: 144, minY: -24, maxY: 80, floorZ: 0 };
  private focusId: string | null = null;
  private showJoists = false;
  private floorOpacity = 0.28;
  private labelZ: number | undefined;
  private labelX: number | undefined;
  private focusMode: "below" | "section" | "iso" | "joists" | "clash" | null = null;
  private showAnnotations = true;
  private highlightIds = new Set<string>();
  private lane3Network: PortNetwork | null = null;
  private lane3Findings: PortNetworkFinding[] = [];
  private lane3Accepted = false;
  private lane3Active = false;
  private lane3Redraw: (() => void) | null = null;
  private stopObservingViewport: (() => void) | null = null;

  /** Light the runs that belong to the selected graph node. */
  highlight(runIds: string[]): void {
    this.highlightIds = new Set(runIds.filter(Boolean));
    this.applyHighlight();
  }

  private applyHighlight(): void {
    this.root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || typeof mesh.userData.runId !== "string") return;
      const material = mesh.material as THREE.MeshStandardMaterial;
      if (!material?.emissive) return;
      const on = this.highlightIds.has(mesh.userData.runId);
      material.emissive.set(on ? 0xf59e0b : 0x000000);
      material.emissiveIntensity = on ? 0.7 : 0;
    });
  }

  /** Show or hide every helper overlay. Pipes, fittings, and framing stay up either way. */
  setAnnotations(shown: boolean): void {
    this.showAnnotations = shown;
    if (this.lane3Active) this.lane3Redraw?.();
    else if (this.analysis) this.setAnalysis(this.analysis);
  }

  /** Replace the classic/lane drawing with a read-only Lane 3 scene. */
  setLane3Scene(draw: (root: THREE.Group) => void, bounds: Frame): void {
    this.lane3Active = true;
    this.analysis = null;
    this.focusId = null;
    this.focusMode = null;
    this.bounds = bounds;
    this.lane3Redraw = () => {
      this.root.clear();
      draw(this.root);
    };
    this.lane3Redraw();
    this.resize();
  }

  clearLane3Scene(): void {
    this.lane3Active = false;
    this.lane3Redraw = null;
    this.resize();
  }

  /** Camera presets that use the current Lane 3 framing bounds. */
  setLane3Preset(preset: "room" | "under" | "side" | "front" | "wall"): void {
    const { cx, cy, span, minY } = this.bounds;
    this.camera.up.set(0, 0, 1);
    if (preset === "room") {
      this.camera.position.set(-span * 0.72, -span * 0.95, span * 0.62);
      this.controls.target.set(span * 0.28, span * 0.22, 14);
    } else if (preset === "under") {
      this.camera.position.set(cx, cy + span * 0.08, -span * 0.58);
      this.controls.target.set(cx, cy, -6);
    } else if (preset === "front") {
      this.camera.position.set(cx, Math.max(cy, 48) + span * 0.35, span * 0.42);
      this.controls.target.set(cx, 4, span * 0.18);
    } else if (preset === "wall") {
      this.camera.position.set(cx + 8, 42, 28);
      this.controls.target.set(cx, 2, 18);
    } else {
      this.camera.position.set(-span * 0.15, minY - span * 0.9, span * 0.42);
      this.controls.target.set(cx, cy * 0.45, 16);
    }
    this.controls.update();
    this.resize();
  }

  /** Frame a Lane 3 subject in internal inches. */
  focusLane3(points: Vec3[], eye: Vec3, target?: Vec3): void {
    const box = points.length
      ? {
          minX: Math.min(...points.map((point) => point.x)),
          maxX: Math.max(...points.map((point) => point.x)),
          minY: Math.min(...points.map((point) => point.y)),
          maxY: Math.max(...points.map((point) => point.y)),
          minZ: Math.min(...points.map((point) => point.z)),
          maxZ: Math.max(...points.map((point) => point.z)),
        }
      : { minX: 0, maxX: 48, minY: -8, maxY: 0, minZ: 24, maxZ: 48 };
    const mid = target ?? {
      x: (box.minX + box.maxX) / 2,
      y: (box.minY + box.maxY) / 2,
      z: (box.minZ + box.maxZ) / 2,
    };
    this.camera.up.set(0, 0, 1);
    this.camera.position.copy(disp(eye));
    this.controls.target.copy(disp(mid));
    this.camera.lookAt(this.controls.target);
    this.controls.update();
    this.resize();
  }

  /** Draw a Lane 3 port network over the current framing. Classic pipes stay, faded. */
  setLane3Preview(network: PortNetwork | null, findings: PortNetworkFinding[] = [], accepted = false): void {
    this.lane3Network = network;
    this.lane3Findings = findings;
    this.lane3Accepted = accepted;
    if (this.analysis) this.setAnalysis(this.analysis);
  }

  constructor(private readonly host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0xd5dee4);
    host.appendChild(this.renderer.domElement);
    const rect = host.getBoundingClientRect();
    this.camera = new THREE.PerspectiveCamera(42, Math.max(rect.width, 1) / Math.max(rect.height, 1), 0.5, 4000);
    this.camera.up.set(0, 0, 1);
    this.camera.position.set(-80, -120, 80);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(40, 30, 14);
    this.controls.enableDamping = true;
    this.controls.update();
    this.scene.add(new THREE.HemisphereLight(0xf7f1e4, 0x6d5a45, 1.15));
    const sun = new THREE.DirectionalLight(0xfff6e8, 1.35);
    sun.position.set(-40, -80, 160);
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight(0xd5e4ef, 0.45);
    fill.position.set(80, 40, 40);
    this.scene.add(fill);
    this.scene.add(this.root);
    this.stopObservingViewport = observeViewportResize(host, () => this.resize());
    this.frame = requestAnimationFrame(() => this.tick());
    this.resize();
  }

  /** Frame one fixture's drain-to-vent path. below looks up through the joists, section looks along the bay, iso ghosts the floor. */
  focusFixture(fixtureId: string, mode: "below" | "section" | "iso"): void {
    this.focusId = fixtureId;
    this.focusMode = mode;
    this.showJoists = true;
    this.floorOpacity = mode === "iso" ? 0.12 : mode === "below" ? 0.16 : 0.28;
    const anchor = this.anchor();
    this.labelZ = anchor?.z;
    this.labelX = anchor?.x;
    if (this.analysis) this.setAnalysis(this.analysis);
    this.resize();
    const path = this.focusFrame(mode);
    if (!path.length) {
      this.setPreset(mode === "section" ? "side" : mode === "below" ? "under" : "room");
      return;
    }
    const subject = path;
    const box = boxOf(subject);
    const mid = {
      x: (box.minX + box.maxX) / 2,
      y: (box.minY + box.maxY) / 2,
      z: (box.minZ + box.maxZ) / 2,
    };
    this.camera.up.set(0, 0, 1);
    if (mode === "below") {
      // Stay under the joist bottoms and look across one bay. A steeper look would line up with the camera's up axis.
      const span = Math.max(box.maxZ - box.minZ, 48);
      const dist = span * 1.2;
      const dir = { x: 0.62, y: -0.58, z: 0.38 };
      const len = Math.hypot(dir.x, dir.y, dir.z);
      this.camera.position.copy(disp({ x: mid.x + (dir.x / len) * dist, y: mid.y + (dir.y / len) * dist, z: mid.z + (dir.z / len) * dist }));
      this.controls.target.copy(disp({ x: mid.x, y: -5, z: mid.z }));
    } else if (mode === "section") {
      const stack = this.analysis?.wcStack;
      const fixture = this.analysis?.project.fixtures.find((item) => item.id === this.focusId);
      if (stack && fixture?.kind === "water-closet") {
        // Profile: elevation vertical, the run across the frame, so the flange, the radius, and the 2% line read as a section.
        const at = stack.inletAt;
        const obstacles = this.analysis?.project.obstacles ?? [];
        const blocking = obstacles.find((item) => item.removed !== true) ?? obstacles[0];
        const midZ = blocking ? (at.z + blocking.alongIn) / 2 : at.z + 4;
        const midY = blocking ? (stack.outletCenterY + blocking.box.max.y) / 2 : stack.outletCenterY / 2;
        const eyeX = blocking ? at.x + 86 : at.x + 32;
        this.camera.position.copy(disp({ x: eyeX, y: midY, z: midZ }));
        this.controls.target.copy(disp({ x: at.x, y: midY, z: midZ }));
      } else {
        // Past the joist ends, in line with the bay, looking back toward the wall. The slope and the vent rise sit in one section.
        const spanZ = Math.max(box.maxZ - box.minZ, 36);
        const spanY = Math.max(box.maxY - box.minY, 36);
        this.camera.position.copy(disp({ x: mid.x + 8, y: box.minY + 6, z: box.maxZ + Math.max(spanZ * 0.9, 72) }));
        this.controls.target.copy(disp({ x: mid.x, y: box.minY + spanY * 0.38, z: (box.minZ + mid.z) / 2 }));
      }
    } else {
      // Room side and a little below, off to one side, so the closet bend, the bay, and the vent riser sit in one frame. Studs are behind the pipe.
      const spanZ = Math.max(box.maxZ - box.minZ, 48);
      this.camera.position.copy(disp({ x: mid.x + 36, y: -14, z: mid.z + spanZ * 0.72 }));
      this.controls.target.copy(disp({ x: mid.x, y: 8, z: mid.z }));
    }
    this.camera.lookAt(this.controls.target);
    this.controls.update();
  }

  /**
   * Room-side close-up of the wall just above the plate, where a lavatory arm,
   * the shared drain, and a vent riser share one bay.
   */
  focusSpot(): void {
    this.focusId = null;
    this.focusMode = null;
    this.showJoists = true;
    this.floorOpacity = 0.2;
    if (this.analysis) this.setAnalysis(this.analysis);
    this.resize();
    this.camera.up.set(0, 0, 1);
    this.camera.position.copy(disp({ x: 78, y: 16, z: 36 }));
    this.controls.target.copy(disp({ x: 44, y: 12, z: 1.75 }));
    this.camera.lookAt(this.controls.target);
    this.controls.update();
  }

  /** Frame a handful of points. Used for the stack tie and the vanity arms. */
  focusAround(points: Vec3[], eye: Vec3): void {
    this.focusId = null;
    this.focusMode = null;
    this.showJoists = true;
    this.floorOpacity = 0.16;
    if (this.analysis) this.setAnalysis(this.analysis);
    this.resize();
    const box = points.length ? boxOf(points) : { minX: 0, maxX: 48, minY: 0, maxY: 48, minZ: 0, maxZ: 12 };
    const mid = { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2, z: (box.minZ + box.maxZ) / 2 };
    this.camera.up.set(0, 0, 1);
    this.camera.position.copy(disp(eye));
    this.controls.target.copy(disp(mid));
    this.camera.lookAt(this.controls.target);
    this.controls.update();
  }

  /**
   * True isometric of the whole wall and the floor. Labels stay off so the runs read as a set.
   * Existing pipe is already drawn gray.
   */
  focusJob(): void {
    this.focusId = null;
    this.focusMode = null;
    this.showJoists = true;
    this.floorOpacity = 0.42;
    if (this.analysis) this.setAnalysis(this.analysis);
    this.resize();
    const points = (this.analysis?.project.runs ?? []).flatMap((run) => run.points);
    const box = points.length ? boxOf(points) : { minX: 0, maxX: 144, minY: -12, maxY: 96, minZ: 0, maxZ: 160 };
    const mid = { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2, z: (box.minZ + box.maxZ) / 2 };
    const span = Math.max(box.maxX - box.minX, box.maxY - box.minY, box.maxZ - box.minZ, 96);
    this.camera.up.set(0, 0, 1);
    this.camera.position.copy(disp({ x: mid.x - span * 0.95, y: mid.y + span * 0.72, z: mid.z + span * 0.95 }));
    this.controls.target.copy(disp(mid));
    this.camera.lookAt(this.controls.target);
    this.controls.update();
  }

  /** A single tag in the 3D view, in internal inches. Used for the stack tie height. */
  mark(at: Vec3, text: string, shift?: { x?: number; y?: number }): void {
    if (!this.showAnnotations) return;
    const tag = sprite(text, "#f4f0e6", 16);
    const pos = disp(at);
    pos.x += shift?.x ?? 0;
    pos.z += shift?.y ?? 8;
    tag.position.copy(pos);
    this.root.add(tag);
  }

  /** Close-up from under the floor, looking along the joist so the bore and the pipe read together. */
  focusHole(center: Vec3): void {
    this.focusId = null;
    this.focusMode = "joists";
    this.showJoists = true;
    this.floorOpacity = 0.12;
    if (this.analysis) this.setAnalysis(this.analysis);
    this.resize();
    this.camera.up.set(0, 0, 1);
    // Joists run in plan Z. Sit below the hole and look along that joist, not across it.
    this.camera.position.copy(disp({ x: center.x, y: center.y - 16, z: center.z - 42 }));
    this.controls.target.copy(disp(center));
    this.camera.lookAt(this.controls.target);
    this.controls.update();
  }

  /** Close-up from below of every joist the pipes actually bore. */
  focusJoists(): void {
    this.focusId = "joists";
    this.focusMode = "joists";
    this.showJoists = true;
    this.floorOpacity = 0.1;
    if (this.analysis) this.setAnalysis(this.analysis);
    this.resize();
    const holes = (this.analysis?.holes ?? []).filter((hole) => hole.memberKind === "joist");
    const box = holes.length
      ? boxOf(holes.map((hole) => hole.center))
      : { minX: 48, maxX: 110, minY: -8, maxY: -2, minZ: 0, maxZ: 40 };
    const mid = { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2, z: (box.minZ + box.maxZ) / 2 };
    this.camera.up.set(0, 0, 1);
    this.camera.position.copy(disp({ x: mid.x + 18, y: mid.y - 22, z: mid.z + 34 }));
    this.controls.target.copy(disp(mid));
    this.camera.lookAt(this.controls.target);
    this.controls.update();
  }

  /**
   * Close-up of the lavatory bay with the numeric tags and axis labels off,
   * and framing outside that bay faded. front looks in from the room; side looks along the wall.
   */
  focusClash(angle: "front" | "side" = "front"): void {
    this.focusId = null;
    this.focusMode = "clash";
    this.showJoists = true;
    this.floorOpacity = 0.08;
    const lav = this.analysis?.project.fixtures.find((fixture) => fixture.kind === "lavatory");
    const drain = this.analysis?.project.runs.find((run) => run.id === lav?.drainRunId);
    const x = drain?.points[0]?.x ?? 42;
    this.labelX = x;
    if (this.analysis) this.setAnalysis(this.analysis);
    this.resize();
    this.camera.up.set(0, 0, 1);
    const target = { x, y: 12, z: 2.4 };
    const eye = angle === "side" ? { x: x - 38, y: 11, z: 16 } : { x: x + 16, y: 15, z: 36 };
    this.camera.position.copy(disp(eye));
    this.controls.target.copy(disp(target));
    this.camera.lookAt(this.controls.target);
    this.controls.update();
  }

  setPreset(preset: "room" | "under" | "side" | "front"): void {
    this.focusId = null;
    this.focusMode = null;
    this.labelZ = undefined;
    this.labelX = undefined;
    this.showJoists = preset === "under";
    this.floorOpacity = 0.28;
    if (this.analysis) this.setAnalysis(this.analysis);
    const { cx, cy, span, minY } = this.bounds;
    if (preset === "room") {
      // Stand outside the origin corner so +X, +Y, and +Z are all in frame.
      this.camera.position.set(-span * 0.72, -span * 0.95, span * 0.62);
      this.controls.target.set(span * 0.28, span * 0.22, 14);
    } else if (preset === "under") {
      const framed = this.frameClosetBend();
      if (framed) {
        this.camera.position.copy(framed.eye);
        this.controls.target.copy(framed.at);
      } else {
        this.camera.position.set(cx, cy - span * 0.15, -span * 0.62);
        this.controls.target.set(cx, cy, -8);
      }
    } else if (preset === "front") {
      // Stand in the room and look back at the wall. Three.js Y is plan depth and Z is height.
      this.camera.position.set(cx, Math.max(cy, 48) + span * 0.35, span * 0.42);
      this.controls.target.set(cx, 4, span * 0.18);
    } else {
      this.camera.position.set(-span * 0.15, minY - span * 0.9, span * 0.42);
      this.controls.target.set(cx, cy * 0.45, 16);
    }
    this.controls.update();
  }

  /** Stand off the pipe centerline, below the joists, looking at the closet bend and the downstream wye. */
  private frameClosetBend(): { eye: THREE.Vector3; at: THREE.Vector3 } | null {
    const analysis = this.analysis;
    if (!analysis) return null;
    const segments = analysis.built.flatMap((run) => run.segments);
    const closet = segments.filter(
      (segment) => segment.service === "drain" && segment.size === 3 && segment.runId !== "main-drain",
    );
    if (!closet.length) return null;
    let bend = closet[0].a;
    for (const segment of closet) {
      const plan = Math.hypot(segment.b.x - segment.a.x, segment.b.z - segment.a.z);
      const drop = Math.abs(segment.b.y - segment.a.y);
      if (drop > plan && drop > 1) bend = segment.b;
    }
    let wye = bend;
    for (const segment of segments) {
      if (segment.service !== "drain" || segment.runId === closet[0].runId || segment.runId === "main-drain") continue;
      const near = closet.some(
        (part) => Math.hypot(segment.b.x - part.a.x, segment.b.z - part.a.z) < 4 || Math.hypot(segment.b.x - part.b.x, segment.b.z - part.b.z) < 4,
      );
      if (near) {
        wye = segment.b;
        break;
      }
    }
    const at = disp({
      x: (bend.x + wye.x) / 2,
      y: Math.min(bend.y, wye.y),
      z: (bend.z + wye.z) / 2,
    });
    const eye = disp({
      x: bend.x + 32,
      y: Math.min(bend.y, wye.y) - 18,
      z: (bend.z + wye.z) / 2 + 26,
    });
    return { eye, at };
  }

  setAnalysis(analysis: Analysis): string[] {
    const renderErrors: string[] = [];
    this.clearLane3Scene();
    this.analysis = analysis;
    this.root.clear();
    this.bounds = frameOf(analysis);
    if (!this.focusId && this.showAnnotations) {
      addPlanGrid(this.root, this.bounds);
      addTriad(this.root, this.bounds.floorZ);
      addFramingGrids(this.root, analysis);
    }

    const focused = analysis.project.fixtures.find((fixture) => fixture.id === this.focusId);
    const pathRuns = new Set([focused?.drainRunId, focused?.ventRunId].filter((id): id is string => !!id));
    for (const member of analysis.members) {
      if (member.kind === "subfloor") continue;
      if (this.focusId && !memberNearFocus(member.kind, member.box, this.labelX)) continue;
      // The section looks along the joists. Drop the joists and blocking between the camera and the pipe so the run and the piece read in profile.
      if (
        this.focusMode === "section" &&
        this.labelX !== undefined &&
        (member.kind === "joist" || member.kind === "blocking") &&
        member.box.min.x > this.labelX + 1
      ) {
        continue;
      }
      const min = member.box.min;
      const max = member.box.max;
      const dx = max.x - min.x;
      const dy = max.y - min.y;
      const dz = max.z - min.z;
      const onPath = (this.analysis?.holes ?? []).some(
        (hole) => hole.memberId === member.id && (pathRuns.size === 0 || pathRuns.has(hole.runId)),
      );
      const bored = this.focusMode === "joists" && member.kind === "joist" && onPath;
      const clashWindow = this.focusMode === "clash" && this.labelX !== undefined && (member.box.max.x < this.labelX - 22 || member.box.min.x > this.labelX + 28);
      const fade =
        clashWindow ||
        (this.focusMode === "iso" && (member.kind === "stud" || member.kind === "plate" || (member.kind === "joist" && !onPath))) ||
        (this.focusMode === "joists" && !bored && member.kind !== "blocking");
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(dx, dz, dy),
        new THREE.MeshStandardMaterial({
          color: WOOD[member.kind],
          roughness: 0.82,
          metalness: 0.02,
          transparent: fade,
          opacity: fade ? 0.07 : 1,
          depthWrite: !fade,
        }),
      );
      const center = disp({ x: min.x + dx / 2, y: min.y + dy / 2, z: min.z + dz / 2 });
      mesh.position.copy(center);
      this.root.add(mesh);
      if (this.showAnnotations && (member.label.startsWith("Header") || member.label.startsWith("Cripple"))) {
        const tag = sprite(member.label, "#fde68a", 8);
        tag.position.copy(center);
        tag.position.z += 6;
        this.root.add(tag);
      }
    }

    const slab = analysis.members.find((member) => member.kind === "subfloor");
    if (slab) {
      const dx = slab.box.max.x - slab.box.min.x;
      const dy = slab.box.max.y - slab.box.min.y;
      const dz = slab.box.max.z - slab.box.min.z;
      const sub = new THREE.Mesh(
        new THREE.BoxGeometry(Math.max(dx, 1), Math.max(dz, 1), Math.max(dy, 0.25)),
        new THREE.MeshStandardMaterial({ color: WOOD.subfloor, transparent: true, opacity: this.floorOpacity, roughness: 1 }),
      );
      sub.position.copy(disp({ x: slab.box.min.x + dx / 2, y: slab.box.min.y + dy / 2, z: slab.box.min.z + dz / 2 }));
      this.root.add(sub);
    }

    if (!this.focusId && this.showAnnotations) addJobMarks(this.root, analysis);

    if (this.showAnnotations) for (const ghost of analysis.ghosts) {
      const points = ghost.points.map((point) => disp(point));
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(points),
        new THREE.LineDashedMaterial({ color: 0x0f766e, dashSize: 2, gapSize: 1.2 }),
      );
      line.computeLineDistances();
      this.root.add(line);
    }

    const keep = this.focusRuns(analysis);
    if (this.showJoists && this.showAnnotations) addJoistNumbers(this.root, analysis, this.labelZ, this.labelX);
    if (!this.lane3Network) for (const run of analysis.built) {
      try {
        const radius = PIPE_OD[run.spec.size] / 2;
        const vent = run.spec.service === "vent" || run.spec.id === "air-stack";
        const existing = run.spec.existing === true || run.spec.id === "main-drain" || run.spec.id === "air-stack";
        const color = existing ? 0x5c6570 : vent ? 0x3d6f8f : 0x2a2a2a;
        const ghost = keep.size > 0 && !keep.has(run.spec.id);
        for (const segment of run.segments) {
          const mesh = cylinder(segment.a, segment.b, radius, color, ghost ? 0.06 : 1);
          mesh.userData.runId = run.spec.id;
          this.root.add(mesh);
        }
        for (const fitting of run.fittings) {
          const mesh = drawFitting(fitting, radius, ghost ? 0.06 : 1, existing);
          mesh.userData.runId = run.spec.id;
          this.root.add(mesh);
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown drawing error";
        renderErrors.push(`${run.spec.name} did not draw: ${message}`);
      }
    }

    for (const marker of !this.showAnnotations || this.focusId ? [] : (analysis.project.markers ?? [])) {
      const flag = new THREE.Mesh(
        new THREE.OctahedronGeometry(2.2, 0),
        new THREE.MeshStandardMaterial({ color: 0xd3453a, emissive: 0x7f1d1d, roughness: 0.4 }),
      );
      flag.position.copy(disp(marker.at));
      flag.position.z += 4;
      this.root.add(flag);
      const tag = sprite("problem", "#fecaca", 18);
      tag.position.copy(disp(marker.at));
      tag.position.z += 10;
      this.root.add(tag);
    }

    drawNailPlates(this.root, analysis);

    if (!this.lane3Network && this.showAnnotations && this.focusMode === "joists" && this.focusId === "joists") {
      for (const hole of analysis.holes) {
        if (hole.memberKind !== "joist") continue;
        const existing = hole.notes.some((note) => note.startsWith("Existing"));
        const which = hole.memberLabel.replace(/^\S+\s/, "");
        const tag = sprite(existing ? `existing ${which}` : `new ${which}`, existing ? "#e5e7eb" : "#fde68a", 8);
        tag.position.copy(disp({ x: hole.center.x + 6, y: hole.center.y - 2.2, z: hole.center.z }));
        this.root.add(tag);
      }
    }

    if (!this.lane3Network && this.showAnnotations) for (const hole of analysis.holes) {
      if (hole.memberKind === "subfloor") continue;
      const segment = analysis.built.flatMap((run) => run.segments).find((item) => item.id === hole.segmentId);
      if (!segment) continue;
      const color = hole.status === "fail" ? 0xd3453a : hole.status === "warn" || hole.status === "deviation" ? 0xd89a14 : 0x1f9d6a;
      const mesh = cylinder(segment.a, segment.b, hole.diameterIn / 2, color, 0.45);
      mesh.scale.set(1, Math.min(1, 3.2 / Math.max(distance(segment.a, segment.b), 0.1)), 1);
      mesh.position.copy(disp(hole.center));
      this.root.add(mesh);
    }

    if (!this.lane3Network && this.showAnnotations && this.focusMode !== "section") {
      for (const hole of analysis.holes) {
        if (hole.memberKind !== "joist") continue;
        const tone = hole.status === "fail" ? "#fecaca" : hole.status === "pass" ? "#bbf7d0" : "#fde68a";
        const word = hole.status === "fail" ? "red" : hole.status === "pass" ? "ok" : "amber";
        const tag = sprite(`${hole.diameterIn.toFixed(2)}" ${word}`, tone, 6);
        tag.position.copy(disp({ x: hole.center.x + 5, y: hole.center.y - 2, z: hole.center.z }));
        this.root.add(tag);
      }
    }

    if (this.focusMode === "section") addRemovedBlocking(this.root, analysis, this.labelX);
    if (this.showAnnotations && this.focusMode === "section" && analysis.wcStack) addWcSectionLabels(this.root, analysis.wcStack);
    if (this.showAnnotations && this.focusMode === "section") addBlockingLabels(this.root, analysis, this.labelX);

    const tight = analysis.budgets.find((budget) => budget.runId === "washer-drain");
    if (this.showAnnotations && tight && this.focusMode !== "section") {
      const label = sprite(`${tight.marginIn.toFixed(2)} in to spare`, "#f4b942");
      label.position.set(60, 8, -2);
      this.root.add(label);
    }
    if (this.showAnnotations && this.focusMode !== "section") addOpenVentArrows(this.root, analysis);

    const cross = analysis.crossings.find((item) => item.status === "fail");
    if (this.showAnnotations && this.focusMode !== "section" && cross) {
      const mark = new THREE.Mesh(
        new THREE.SphereGeometry(1.6, 16, 12),
        new THREE.MeshStandardMaterial({ color: 0xc026d3, emissive: 0x6b1158, roughness: 0.4 }),
      );
      mark.position.copy(disp(cross.point));
      this.root.add(mark);
      const tag = sprite("crossing", "#f0abfc", 16);
      tag.position.copy(disp(cross.point));
      tag.position.z += 6;
      this.root.add(tag);
    }
    if (this.lane3Network) this.drawLane3Network(this.lane3Network, this.lane3Findings, this.lane3Accepted);
    this.applyHighlight();
    return renderErrors;
  }

  private drawLane3Network(network: PortNetwork, findings: PortNetworkFinding[], accepted: boolean): void {
    const ports = new Map(network.ports.map((port) => [port.id, port.point]));
    for (const pipe of network.pipes) {
      const a = ports.get(pipe.fromPortId);
      const b = ports.get(pipe.toPortId);
      if (!a || !b) continue;
      const shower = pipe.id.includes("fixture-4");
      const main = pipe.id.startsWith("main.");
      const vent = pipe.service === "dry-vent";
      const color = accepted
        ? (shower ? 0xe66a00 : main ? 0x135eab : vent ? 0x3d6f8f : 0x2a2a2a)
        : (shower ? 0xe66a00 : main ? 0x135eab : vent ? 0x3d6f8f : 0x9a3412);
      const mesh = cylinder(a, b, pipeRadius(pipe.sizeIn), color, accepted ? 1 : 0.92);
      mesh.userData.runId = pipe.id;
      this.root.add(mesh);
    }
    for (const fitting of network.fittings) {
      const points = fitting.ports.map((item) => ports.get(item.portId)).filter((point): point is NonNullable<typeof point> => !!point);
      if (!points.length) continue;
      const at = points.reduce((sum, point) => ({ x: sum.x + point.x / points.length, y: sum.y + point.y / points.length, z: sum.z + point.z / points.length }), { x: 0, y: 0, z: 0 });
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(1.15, 14, 10),
        new THREE.MeshStandardMaterial({ color: accepted ? 0x334155 : 0x9a3412, roughness: 0.4 }),
      );
      mesh.position.copy(disp(at));
      this.root.add(mesh);
    }
    for (const finding of findings) {
      const at = findingPoint(network, finding.objectId);
      if (!at) continue;
      const mark = new THREE.Mesh(
        new THREE.SphereGeometry(1.5, 12, 10),
        new THREE.MeshStandardMaterial({ color: finding.severity === "warning" ? 0xd89a14 : 0xd3453a, roughness: 0.35 }),
      );
      mark.position.copy(disp(at));
      this.root.add(mark);
    }
  }

  private focusRuns(analysis: Analysis): Set<string> {
    const keep = new Set<string>();
    if (!this.focusId) return keep;
    const fixture = analysis.project.fixtures.find((item) => item.id === this.focusId || item.kind === this.focusId);
    if (!fixture) return keep;
    keep.add(fixture.drainRunId);
    if (fixture.ventRunId) keep.add(fixture.ventRunId);
    keep.add("main-drain");
    const drain = analysis.project.runs.find((run) => run.id === fixture.drainRunId);
    if (!drain) return keep;
    for (const run of analysis.project.runs) {
      const touches = run.points.some((point) => drain.points.some((other) => Math.hypot(point.x - other.x, point.y - other.y, point.z - other.z) < 2));
      if (touches) keep.add(run.id);
    }
    return keep;
  }

  /** Camera subject. Below frames the drain in the bay. Section and iso include the vent rise, not the rest of the main. */
  private focusFrame(mode: "below" | "section" | "iso"): { x: number; y: number; z: number }[] {
    if (!this.analysis) return [];
    const fixture = this.analysis.project.fixtures.find((item) => item.id === this.focusId || item.kind === this.focusId);
    const drain = this.analysis.project.runs.find((run) => run.id === fixture?.drainRunId);
    const own = drain?.points ?? [];
    if (mode === "below") {
      const low = own.filter((point) => point.y < 8);
      return low.length >= 2 ? low : own;
    }
    const fixtureVent = this.analysis.project.runs.find((run) => run.id === fixture?.ventRunId);
    const ventPoints = fixtureVent?.points.filter((point) => point.y < 70) ?? [];
    if (mode === "section") return [...own, ...ventPoints];
    const keep = this.focusRuns(this.analysis);
    const near = (point: { x: number; y: number; z: number }) =>
      own.some((other) => Math.hypot(point.x - other.x, point.z - other.z) < 40 && point.y < 70);
    return this.analysis.project.runs
      .filter((run) => keep.has(run.id) && run.id !== "air-stack")
      .flatMap((run) => (run.id === "main-drain" ? run.points.filter(near) : run.points.filter(near)));
  }

  /** Joist numbers sit beside the focused drain, not at mid-span where the camera is. */
  private anchor(): { x: number; z: number } | undefined {
    if (!this.analysis || !this.focusId) return undefined;
    const fixture = this.analysis.project.fixtures.find((item) => item.id === this.focusId || item.kind === this.focusId);
    const drain = this.analysis.project.runs.find((run) => run.id === fixture?.drainRunId);
    const low = drain?.points.filter((point) => point.y < 8) ?? [];
    const point = low[Math.floor(low.length / 2)] ?? drain?.points[0];
    return point ? { x: point.x, z: point.z } : undefined;
  }

  resize(): void {
    const { width, height } = viewportCssSize(this.host);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  dispose(): void {
    this.stopObservingViewport?.();
    this.stopObservingViewport = null;
    cancelAnimationFrame(this.frame);
    this.controls.dispose();
    this.renderer.dispose();
  }

  private tick = (): void => {
    this.frame = requestAnimationFrame(this.tick);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };
}

function addWcSectionLabels(root: THREE.Group, stack: NonNullable<Analysis["wcStack"]>): void {
  const at = stack.inletAt;
  const place = (text: string, y: number, color: string, zShift: number) => {
    const tag = sprite(text, color, 4.2);
    tag.position.copy(disp({ x: at.x, y, z: at.z + zShift }));
    root.add(tag);
  };
  const line = (label: string) => stack.lines.find((item) => item.label === label);
  place("floor 0", 1.1, "#e2e8f0", -10);
  const hub = line("Bend hub face");
  if (hub) place(`hub face ${hub.y.toFixed(2)}"`, hub.y, "#fde68a", -10);
  const spigot = line("Flange spigot end");
  if (spigot) place(`spigot ${spigot.y.toFixed(2)}"`, spigot.y, "#fde68a", 8);
  place(`radius ${stack.radiusIn.toFixed(2)}"`, stack.outletCenterY + stack.radiusIn * 0.55, "#93c5fd", -10);
  place(`outlet CL ${stack.outletCenterY.toFixed(2)}"`, stack.outletCenterY, "#bbf7d0", 8);
  place(`invert ${stack.outletInvertY.toFixed(2)}"`, stack.outletInvertY, "#bbf7d0", -10);
  place(`joist top ${stack.joistTopY.toFixed(2)}"`, stack.joistTopY, "#fdba74", 14);
  place(`joist bottom ${stack.joistBottomY.toFixed(2)}"`, stack.joistBottomY, "#fdba74", 8);
  const tone = stack.marginIn < -0.05 ? "#fecaca" : "#bbf7d0";
  const word = stack.shortfallIn > 0.05 ? `${stack.shortfallIn.toFixed(2)}" below the main` : `${stack.marginIn.toFixed(2)}" above the main`;
  place(`2% tie ${word}`, stack.outletCenterY - 1.6, tone, 16);
}

function bayHolds(box: { min: Vec3; max: Vec3 }, x: number | undefined): boolean {
  if (x === undefined) return true;
  return box.min.x - 1 <= x && x <= box.max.x + 1;
}

/** The router took the piece out. Draw the bay at the camera so the section still shows where the pipe was held. */
function addRemovedBlocking(root: THREE.Group, analysis: Analysis, focusX: number | undefined): void {
  for (const obstacle of analysis.project.obstacles ?? []) {
    if (!obstacle.removed || !bayHolds(obstacle.box, focusX)) continue;
    const dx = obstacle.box.max.x - obstacle.box.min.x;
    const dy = obstacle.box.max.y - obstacle.box.min.y;
    const dz = obstacle.box.max.z - obstacle.box.min.z;
    const geometry = new THREE.BoxGeometry(dx, dz, dy);
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xb45309,
        emissiveIntensity: 0.85,
        roughness: 0.35,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      }),
    );
    const at = disp({
      x: obstacle.box.min.x + dx / 2,
      y: obstacle.box.min.y + dy / 2,
      z: obstacle.box.min.z + dz / 2,
    });
    mesh.position.copy(at);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), new THREE.LineBasicMaterial({ color: 0xfde68a }));
    edges.position.copy(at);
    root.add(mesh, edges);
  }
}

function addBlockingLabels(root: THREE.Group, analysis: Analysis, focusX?: number): void {
  const seen = new Set<string>();
  for (const obstacle of analysis.project.obstacles ?? []) {
    if (seen.has(obstacle.sourceId) || !bayHolds(obstacle.box, focusX)) continue;
    seen.add(obstacle.sourceId);
    const text = obstacle.removed
      ? "blocking removed"
      : `blocking ${obstacle.heightFromBottomIn.toFixed(2)}" off the joist bottom`;
    const tag = sprite(text, "#fdba74", 8);
    const tagY = obstacle.removed ? obstacle.box.min.y - 2.4 : obstacle.box.max.y + 1.2;
    tag.position.copy(disp({ x: (obstacle.box.min.x + obstacle.box.max.x) / 2, y: tagY, z: obstacle.alongIn }));
    root.add(tag);
  }
}

function memberNearFocus(kind: string, box: { min: Vec3; max: Vec3 }, anchorX?: number): boolean {
  if (anchorX === undefined) return true;
  if (kind !== "joist" && kind !== "stud") return true;
  const x = (box.min.x + box.max.x) / 2;
  return Math.abs(x - anchorX) < (kind === "joist" ? 30 : 46);
}

function addJoistNumbers(root: THREE.Group, analysis: Analysis, anchorZ?: number, anchorX?: number): void {
  const joists = analysis.members.filter((member) => member.kind === "joist" && memberNearFocus("joist", member.box, anchorX));
  joists.forEach((member) => {
    const index = analysis.members.filter((item) => item.kind === "joist").indexOf(member);
    const tag = sprite(String(index + 1), "#f8fafc", 10);
    const x = (member.box.min.x + member.box.max.x) / 2;
    const span = member.box.max.z - member.box.min.z;
    const z =
      anchorZ === undefined ? member.box.min.z + Math.min(18, span * 0.2) : Math.min(Math.max(anchorZ, member.box.min.z + 4), member.box.max.z - 4);
    tag.position.copy(disp({ x, y: member.box.min.y - 1.4, z }));
    root.add(tag);
  });
}

function boxOf(points: { x: number; y: number; z: number }[]): { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const point of points) {
    minX = Math.min(minX, point.x);
    maxX = Math.max(maxX, point.x);
    minY = Math.min(minY, point.y);
    maxY = Math.max(maxY, point.y);
    minZ = Math.min(minZ, point.z);
    maxZ = Math.max(maxZ, point.z);
  }
  return { minX, maxX, minY, maxY, minZ, maxZ };
}

function frameOf(analysis: Analysis): Frame {
  const floorZ = subfloorTopIn(analysis.project);
  let minX = 0;
  let maxX = 12;
  let minY = 0;
  let maxY = 12;
  let minZ = floorZ;
  let maxZ = floorZ + 12;
  const take = (point: Vec3) => {
    const shown = disp(point);
    minX = Math.min(minX, shown.x);
    maxX = Math.max(maxX, shown.x);
    minY = Math.min(minY, shown.y);
    maxY = Math.max(maxY, shown.y);
    minZ = Math.min(minZ, shown.z);
    maxZ = Math.max(maxZ, shown.z);
  };
  take({ x: 0, y: floorZ, z: 0 });
  for (const member of analysis.members) {
    take(member.box.min);
    take(member.box.max);
  }
  for (const run of analysis.built) {
    for (const segment of run.segments) {
      take(segment.a);
      take(segment.b);
    }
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
    floorZ,
  };
}

function addPlanGrid(parent: THREE.Group, frame: Frame, labels = true): void {
  const z = frame.floorZ;
  const minX = Math.floor(frame.minX / 12) * 12;
  const maxX = Math.ceil(frame.maxX / 12) * 12;
  const minY = Math.floor(frame.minY / 12) * 12;
  const maxY = Math.ceil(frame.maxY / 12) * 12;
  const points: THREE.Vector3[] = [];
  for (let x = minX; x <= maxX + 1e-6; x += 12) {
    points.push(new THREE.Vector3(x, minY, z), new THREE.Vector3(x, maxY, z));
  }
  for (let y = minY; y <= maxY + 1e-6; y += 12) {
    points.push(new THREE.Vector3(minX, y, z), new THREE.Vector3(maxX, y, z));
  }
  parent.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: 0x7f9098 })));
  if (!labels) return;
  for (let x = minX; x <= maxX + 1e-6; x += 12) {
    const label = footLabel(`${x / 12}`);
    label.position.set(x, minY - 16, z + 2);
    parent.add(label);
  }
  for (let y = minY; y <= maxY + 1e-6; y += 12) {
    if (Math.abs(y) < 1e-6) continue;
    const label = footLabel(`${y / 12}`);
    label.position.set(minX - 20, y, z + 2);
    parent.add(label);
  }
}

/** Stud centers and joist centers, so a layout offset shows up as two grids that do not share a line. */
function addFramingGrids(parent: THREE.Group, analysis: Analysis): void {
  const project = analysis.project;
  const floor = project.floor;
  const yTop = subfloorTopIn(project);
  const joists = joistCenters(floor);
  const studs = studCenters(project.wall);
  if (joists.length === 0 && studs.length === 0) return;
  const span = gridSpan(project, joists);
  for (let index = 0; index < studs.length; index++) {
    const x = studs[index];
    parent.add(cylinder(v(x, yTop + 0.85, span.z0), v(x, yTop + 0.85, span.z1), 0.08, 0xd9cbb8, 0.45));
    const tag = sprite(String(index + 1), "#fdba74", 8);
    tag.position.copy(disp(v(x, yTop + 8, project.wall.faceIn + wallThickness(project.wall) + 6)));
    parent.add(tag);
  }
  if (floor.runAxis === "z") {
    for (const x of joists) {
      parent.add(cylinder(v(x, yTop - 1.15, floor.runStartIn), v(x, yTop - 1.15, floor.runEndIn), 0.22, 0x0e7490, 1));
    }
  } else {
    for (const z of joists) {
      parent.add(cylinder(v(floor.runStartIn, yTop - 1.15, z), v(floor.runEndIn, yTop - 1.15, z), 0.22, 0x0e7490, 1));
    }
  }
}

function gridSpan(project: Project, joists: number[]): { z0: number; z1: number } {
  const floor = project.floor;
  if (floor.runAxis === "z") return { z0: floor.runStartIn, z1: floor.runEndIn };
  const low = Math.min(...joists);
  const high = Math.max(...joists);
  return { z0: low - floor.spacingIn / 2, z1: high + floor.spacingIn / 2 };
}

function addTriad(parent: THREE.Group, floorZ: number): void {
  const origin = new THREE.Vector3(0, 0, floorZ);
  const length = 36;
  const axes: [THREE.Vector3, number, string, string, THREE.Vector3][] = [
    [new THREE.Vector3(1, 0, 0), 0xe11d48, "+X", "#fecdd3", new THREE.Vector3(0, 5, 4)],
    [new THREE.Vector3(0, 1, 0), 0x16a34a, "+Y", "#bbf7d0", new THREE.Vector3(5, 0, 4)],
    [new THREE.Vector3(0, 0, 1), 0x2563eb, "+Z", "#dbeafe", new THREE.Vector3(5, 4, 0)],
  ];
  for (const [dir, color, name, ink, nudge] of axes) {
    parent.add(new THREE.ArrowHelper(dir, origin, length, color, 8, 4));
    const tag = sprite(name, ink, 11);
    tag.position.copy(origin).addScaledVector(dir, length + 2).add(nudge);
    parent.add(tag);
  }
}

/** An open vent end points off as an arrow. A tie on another pipe draws the fitting instead. */
function addOpenVentArrows(parent: THREE.Group, analysis: Analysis): void {
  const hosts = analysis.project.runs.filter((run) => run.points.length > 1);
  const onPipe = (points: Vec3[], at: Vec3) => {
    for (let i = 1; i < points.length; i++) if (segmentProximity(points[i - 1], points[i], at, at).gap <= 0.75) return true;
    return false;
  };
  for (const run of analysis.project.runs) {
    if (run.service !== "vent" || run.id === "air-stack" || run.points.length < 2) continue;
    const end = run.points[run.points.length - 1];
    const prev = run.points[run.points.length - 2];
    if (hosts.some((host) => host.id !== run.id && onPipe(host.points, end))) continue;
    const dir = new THREE.Vector3(end.x - prev.x, end.z - prev.z, end.y - prev.y);
    if (dir.length() < 0.2) continue;
    parent.add(new THREE.ArrowHelper(dir.normalize(), disp(end), 11, 0x3d6f8f, 4.2, 2.6));
  }
}

function addJobMarks(parent: THREE.Group, analysis: Analysis): void {
  const project = analysis.project;
  for (const shift of project.routeChoices?.shifts ?? []) {
    const fixture = project.fixtures.find((item) => item.name === shift.name);
    const at = project.runs.find((run) => run.id === fixture?.drainRunId)?.points[0];
    if (!at) continue;
    const tag = sprite(`${shift.name} ${shift.inches > 0 ? "+" : ""}${shift.inches.toFixed(1)}"`, "#e2e8f0", 9);
    tag.position.copy(disp(at));
    tag.position.z += 8;
    parent.add(tag);
  }
  for (const bump of project.bumpOuts ?? []) {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(Math.max(bump.x1 - bump.x0, 0.4), Math.max(bump.z1 - bump.z0, 0.4), Math.max(bump.y1 - bump.y0, 0.4)),
      new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0xb45309, emissiveIntensity: 0.25, transparent: true, opacity: 0.42, roughness: 0.7, depthWrite: false }),
    );
    box.position.copy(disp({ x: (bump.x0 + bump.x1) / 2, y: (bump.y0 + bump.y1) / 2, z: (bump.z0 + bump.z1) / 2 }));
    parent.add(box);
  }
  for (const guide of project.guides ?? []) {
    const points = guide.points.map((point) => disp(point));
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineDashedMaterial({ color: 0x475569, dashSize: 2.4, gapSize: 1.4, transparent: true, opacity: 0.95 }),
    );
    line.computeLineDistances();
    parent.add(line);
    const end = guide.points[guide.points.length - 1];
    if (end) {
      const tag = sprite(guide.label, "#e2e8f0", 16);
      tag.position.copy(disp(end));
      tag.position.z += 6;
      parent.add(tag);
    }
  }
  for (const box of project.washerBoxes ?? []) {
    const dx = box.max.x - box.min.x;
    const dy = box.max.y - box.min.y;
    const dz = box.max.z - box.min.z;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(Math.max(dx, 0.3), Math.max(dz, 0.3), Math.max(dy, 0.3)),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.55, roughness: 0.6 }),
    );
    mesh.position.copy(disp({ x: (box.min.x + box.max.x) / 2, y: (box.min.y + box.max.y) / 2, z: (box.min.z + box.max.z) / 2 }));
    parent.add(mesh);
  }
  for (const hole of project.existingHoles ?? []) {
    parent.add(ring(hole.center, Math.max(hole.diameterIn / 2, 0.4), 0x4b5563, hole.member === "joist" || hole.member === "subfloor"));
  }
  for (const crossing of subfloorCrossings(project)) {
    const fixture = project.fixtures.find((item) => item.drainRunId === crossing.runId || item.ventRunId === crossing.runId);
    const outlet = fixture?.outlet ?? (fixture ? defaultOutlet(fixture.kind) : "wall");
    const start = project.runs.find((run) => run.id === crossing.runId)?.points[0];
    const atFixture = start ? Math.hypot(crossing.x - start.x, crossing.z - start.z) < 6 : false;
    const legal = crossing.service === "vent" ? underWall(project, crossing) : outlet === "floor" ? atFixture && !underWall(project, crossing) : underWall(project, crossing);
    parent.add(ring({ x: crossing.x, y: subfloorTopIn(project) + 0.55, z: crossing.z }, 2.4, legal ? 0x111827 : 0xd3453a, true));
  }
}

function ring(at: Vec3, radius: number, color: number, flat: boolean): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.TorusGeometry(Math.max(radius, 1.1), 0.28, 8, 28),
    new THREE.MeshStandardMaterial({ color, roughness: 0.35, emissive: color, emissiveIntensity: 0.35 }),
  );
  mesh.position.copy(disp(at));
  if (flat) mesh.rotation.x = Math.PI / 2;
  return mesh;
}

function distance(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function drawFitting(
  fitting: { kind?: string; catalogId: string; at: Vec3; illegal?: boolean; roll?: BranchRoll; sizeLabel?: string },
  radius: number,
  opacity = 1,
  existing = false,
): THREE.Object3D {
  const kind = fitting.kind ?? fitting.catalogId;
  const color = fitting.illegal ? 0xd3453a : existing ? 0x6b7280 : 0xd7a441;
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.15, transparent: opacity < 1, opacity });
  if (fitting.roll && (kind === "sanitary-tee" || kind === "san-tee" || kind === "wye" || kind === "combo")) {
    return drawRolledWye(fitting.at, fitting.roll, radius, color, opacity, fitting.sizeLabel);
  }
  let mesh: THREE.Object3D;
  if (kind === "p-trap") {
    mesh = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.7, radius * 0.45, 10, 16, Math.PI), material);
  } else if (kind === "closet-flange" || kind === "closet-flange") {
    mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius + 1.1, radius + 1.1, 0.45, 20), material);
    mesh.rotation.x = Math.PI / 2;
  } else if (kind === "reducer" || kind === "bushing") {
    mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.7, radius + 0.4, radius * 1.6, 12), material);
    mesh.rotation.x = Math.PI / 2;
  } else if (kind === "sanitary-tee" || kind === "san-tee" || kind === "wye" || kind === "combo") {
    mesh = new THREE.Mesh(new THREE.OctahedronGeometry(radius + 0.55, 0), material);
  } else if (kind === "cleanout") {
    mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.35, radius + 0.55, radius * 0.7, 16), material);
    mesh.rotation.x = Math.PI / 2;
  } else {
    const scale = kind === "sixteenth-bend" ? 0.75 : kind === "eighth-bend" ? 0.9 : 1;
    mesh = new THREE.Mesh(new THREE.SphereGeometry((radius + 0.35) * scale, 14, 10), material);
  }
  mesh.position.copy(disp(fitting.at));
  return mesh;
}

/** Hub, run, and the angled branch, turned so the roll about the host is visible. */
function drawRolledWye(at: Vec3, roll: BranchRoll, radius: number, color: number, opacity: number, sizeLabel = ""): THREE.Group {
  const group = new THREE.Group();
  const hostSize = Number(sizeLabel.split("x")[0]);
  const hostRadius = PIPE_OD[hostSize as 2] ? PIPE_OD[hostSize as 2] / 2 : radius * 1.6;
  // The run has to sit outside the host barrel. A 3×2 wye on a 2" branch would otherwise disappear inside the closet.
  const runRadius = Math.max(hostRadius, radius) * 1.14;
  const branchRadius = radius * 1.22;
  const upstream = add(at, mul(roll.hostAxis, -roll.runUpIn));
  const downstream = add(at, mul(roll.hostAxis, roll.runDownIn));
  const branchEnd = add(at, mul(roll.branchDir, roll.branchIn));
  const hub = add(upstream, mul(roll.hostAxis, Math.min(1.1, roll.runUpIn * 0.28)));
  group.add(cylinder(upstream, downstream, runRadius, color, opacity));
  group.add(cylinder(at, branchEnd, branchRadius, color, opacity));
  group.add(cylinder(upstream, hub, runRadius * 1.22, color, opacity));
  const crotch = new THREE.Mesh(
    new THREE.SphereGeometry(runRadius * 0.92, 16, 12),
    new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.15, transparent: opacity < 1, opacity }),
  );
  crotch.position.copy(disp(at));
  group.add(crotch);
  if (opacity > 0.5) {
    const word = roll.rollDeg < 0 ? `rolled down ${Math.abs(roll.rollDeg)}°` : `rolled ${roll.rollDeg}°`;
    const tag = sprite(word, "#f8e7c1", 7);
    tag.position.copy(disp(branchEnd));
    tag.position.y += 2.4;
    group.add(tag);
  }
  return group;
}

function pipeRadius(sizeIn: number): number {
  const nominal = ([1.25, 1.5, 2, 3, 4] as Nominal[]).find((size) => Math.abs(size - sizeIn) < 1e-6);
  return (nominal ? PIPE_OD[nominal] : Math.max(sizeIn, 1.25)) / 2;
}

function findingPoint(network: PortNetwork, objectId?: string): Vec3 | undefined {
  if (!objectId) return undefined;
  const pipe = network.pipes.find((item) => objectId === item.id || objectId.startsWith(`${item.id}/`) || objectId.includes(`${item.id}/`));
  if (pipe) {
    const a = network.ports.find((port) => port.id === pipe.fromPortId)?.point;
    const b = network.ports.find((port) => port.id === pipe.toPortId)?.point;
    if (a && b) return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 };
  }
  const fitting = network.fittings.find((item) => objectId === item.id || objectId.startsWith(`${item.id}/`) || objectId.includes(item.id));
  if (!fitting) return undefined;
  const points = fitting.ports.map((item) => network.ports.find((port) => port.id === item.portId)?.point)
    .filter((point): point is NonNullable<typeof point> => !!point);
  if (!points.length) return undefined;
  return points.reduce((sum, point) => ({
    x: sum.x + point.x / points.length,
    y: sum.y + point.y / points.length,
    z: sum.z + point.z / points.length,
  }), { x: 0, y: 0, z: 0 });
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

function footLabel(text: string): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.Sprite();
  ctx.font = "bold 42px sans-serif";
  ctx.lineWidth = 8;
  ctx.strokeStyle = "rgba(255, 252, 247, 0.92)";
  ctx.fillStyle = "#1f2933";
  ctx.strokeText(text, 16, 46);
  ctx.fillText(text, 16, 46);
  const material = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthTest: false });
  const label = new THREE.Sprite(material);
  label.scale.set(10, 5, 1);
  return label;
}

function sprite(text: string, color: string, scale = 22): THREE.Sprite {
  const canvas = document.createElement("canvas");
  const font = "bold 40px sans-serif";
  const probe = document.createElement("canvas").getContext("2d");
  if (probe) probe.font = font;
  const textWidth = probe ? probe.measureText(text).width : text.length * 22;
  const width = Math.max(256, Math.ceil(textWidth) + 40);
  canvas.width = width;
  canvas.height = 96;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.Sprite();
  ctx.clearRect(0, 0, width, 96);
  ctx.fillStyle = "rgba(28, 24, 20, 0.82)";
  ctx.fillRect(4, 22, width - 8, 52);
  ctx.fillStyle = color;
  ctx.font = font;
  ctx.fillText(text, 16, 60);
  const material = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthTest: false });
  const spriteMesh = new THREE.Sprite(material);
  spriteMesh.scale.set(scale * (width / 256), scale * 0.32, 1);
  return spriteMesh;
}

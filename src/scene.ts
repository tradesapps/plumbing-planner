import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { PIPE_OD } from "./data/fittings";
import type { Analysis, Vec3 } from "./types";

const WOOD = {
  joist: 0xc4a06a,
  stud: 0xe6d3ad,
  plate: 0x9a7448,
  blocking: 0x6f4e32,
  subfloor: 0xf4efe6,
};

export class Viewer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  private readonly root = new THREE.Group();
  private frame = 0;

  constructor(private readonly host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0xd5dee4);
    host.appendChild(this.renderer.domElement);
    const rect = host.getBoundingClientRect();
    this.camera = new THREE.PerspectiveCamera(42, Math.max(rect.width, 1) / Math.max(rect.height, 1), 0.5, 2000);
    this.camera.position.set(-30, 48, -150);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(78, 6, 4);
    this.controls.enableDamping = true;
    this.controls.update();
    this.scene.add(new THREE.HemisphereLight(0xf7f1e4, 0x6d5a45, 1.15));
    const sun = new THREE.DirectionalLight(0xfff6e8, 1.35);
    sun.position.set(-40, 120, -80);
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight(0xd5e4ef, 0.45);
    fill.position.set(80, 20, 40);
    this.scene.add(fill);
    this.scene.add(this.root);
    const grid = new THREE.GridHelper(220, 22, 0x9aa8b0, 0xb7c3c9);
    grid.position.set(72, -10.02, 10);
    this.scene.add(grid);
    this.frame = requestAnimationFrame(() => this.tick());
  }

  setPreset(preset: "room" | "under" | "side"): void {
    if (preset === "room") {
      this.camera.position.set(70, 42, -150);
      this.controls.target.set(90, 18, 4);
    } else if (preset === "under") {
      this.camera.position.set(55, -36, 55);
      this.controls.target.set(70, -4, 4);
    } else {
      this.camera.position.set(-10, 18, -110);
      this.controls.target.set(72, -2, 4);
    }
    this.controls.update();
  }

  setAnalysis(analysis: Analysis): void {
    this.root.clear();
    for (const member of analysis.members) {
      if (member.kind === "subfloor") continue;
      const size = member.box.max;
      const min = member.box.min;
      const dx = size.x - min.x;
      const dy = size.y - min.y;
      const dz = size.z - min.z;
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(dx, dy, dz),
        new THREE.MeshStandardMaterial({
          color: WOOD[member.kind],
          roughness: 0.82,
          metalness: 0.02,
        }),
      );
      mesh.position.set(min.x + dx / 2, min.y + dy / 2, min.z + dz / 2);
      this.root.add(mesh);
    }
    const floor = analysis.project.floor;
    const sub = new THREE.Mesh(
      new THREE.BoxGeometry(floor.runEndIn - floor.runStartIn, analysis.project.subfloorIn, 120),
      new THREE.MeshStandardMaterial({ color: WOOD.subfloor, transparent: true, opacity: 0.28, roughness: 1 }),
    );
    sub.position.set((floor.runStartIn + floor.runEndIn) / 2, floor.topIn + analysis.project.subfloorIn / 2, 20);
    this.root.add(sub);

    for (const ghost of analysis.ghosts) {
      const points = ghost.points.map((point) => new THREE.Vector3(point.x, point.y, point.z));
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(points),
        new THREE.LineDashedMaterial({ color: 0x0f766e, dashSize: 2, gapSize: 1.2 }),
      );
      line.computeLineDistances();
      this.root.add(line);
    }

    for (const run of analysis.built) {
      const radius = PIPE_OD[run.spec.size] / 2;
      const color = run.spec.id === "stack" ? 0x1c1c1c : run.spec.service === "vent" ? 0x3d6f8f : 0x2a2a2a;
      for (const segment of run.segments) {
        this.root.add(cylinder(segment.a, segment.b, radius, color, 1));
      }
      for (const fitting of run.fittings) {
        const marker = new THREE.Mesh(
          new THREE.SphereGeometry(radius + 0.35, 14, 10),
          new THREE.MeshStandardMaterial({ color: 0xd7a441, roughness: 0.45, metalness: 0.15 }),
        );
        marker.position.set(fitting.at.x, fitting.at.y, fitting.at.z);
        this.root.add(marker);
      }
    }

    for (const hole of analysis.holes) {
      if (hole.memberKind === "subfloor") continue;
      const segment = analysis.built.flatMap((run) => run.segments).find((item) => item.id === hole.segmentId);
      if (!segment) continue;
      const color = hole.status === "fail" ? 0xd3453a : hole.status === "warn" ? 0xd89a14 : 0x1f9d6a;
      const mesh = cylinder(segment.a, segment.b, hole.diameterIn / 2, color, 0.45);
      mesh.scale.set(1, Math.min(1, 3.2 / Math.max(distance(segment.a, segment.b), 0.1)), 1);
      mesh.position.set(hole.center.x, hole.center.y, hole.center.z);
      this.root.add(mesh);
    }

    const tight = analysis.budgets.find((budget) => budget.runId === "washer-drain");
    if (tight) {
      const label = sprite(`${tight.marginIn.toFixed(2)} in to spare`, "#f4b942");
      label.position.set(60, -2.2, 8);
      this.root.add(label);
    }
    const cross = analysis.crossings.find((item) => item.status !== "pass");
    if (cross) {
      const mark = new THREE.Mesh(
        new THREE.SphereGeometry(1.6, 16, 12),
        new THREE.MeshStandardMaterial({ color: 0xc026d3, emissive: 0x6b1158, roughness: 0.4 }),
      );
      mark.position.set(cross.point.x, cross.point.y, cross.point.z);
      this.root.add(mark);
      const tag = sprite("vent over drain", "#f0abfc");
      tag.position.set(cross.point.x, cross.point.y + 6, cross.point.z);
      this.root.add(tag);
    }
    const stackTag = sprite("stack", "#f5f0e6");
    stackTag.position.set(analysis.project.stack.alongIn, 78, 8);
    this.root.add(stackTag);
  }

  resize(): void {
    const rect = this.host.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  dispose(): void {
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

function distance(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function cylinder(a: Vec3, b: Vec3, radius: number, color: number, opacity: number): THREE.Mesh {
  const direction = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z);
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
  mesh.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  return mesh;
}

function sprite(text: string, color: string): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.Sprite();
  ctx.clearRect(0, 0, 512, 96);
  ctx.fillStyle = "rgba(28, 24, 20, 0.88)";
  ctx.fillRect(8, 18, 496, 60);
  ctx.fillStyle = color;
  ctx.font = "bold 36px sans-serif";
  ctx.fillText(text, 22, 58);
  const material = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthTest: false });
  const spriteMesh = new THREE.Sprite(material);
  spriteMesh.scale.set(22, 4.1, 1);
  return spriteMesh;
}

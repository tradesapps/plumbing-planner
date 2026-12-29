import type { FittingDatums } from "./fitting-datums";
import { cutFrame, type PipeDatums } from "./pipe-datums";
import type { OutletGuide } from "./outlet-guide";
import type { clocking } from "./clocking";
import * as T from "three";
import { Vector3 as V } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { build, DEPTH, TRAP_FACE, RISE } from "./model";
import type { Pose, Target, Part, Locks } from "./model";
import { position, type Segment } from "./segment";
import { sample, type Sweep } from "./map";
import type { Session } from "./session";

type Group = T.Group;
const Z = new V(0, 0, 1);
const INK = 0x303d4b,
  TEAL = 0x008b89,
  ORANGE = 0xf48222;
function along(p: V, d: V, t: number) {
  return p.clone().addScaledVector(d, t);
}
function solid(root: Group, g: T.BufferGeometry, color: number) {
  const m = new T.Mesh(
    g,
    new T.MeshStandardMaterial({
      color,
      roughness: 0.42,
      metalness: 0.12,
      side: T.DoubleSide,
    }),
  );
  root.add(m);
  return m;
}
function tube(root: Group, a: V, b: V, r: number, color: number) {
  if (a.distanceTo(b) < 1e-6) return;
  const mesh = solid(
    root,
    new T.CylinderGeometry(r, r, a.distanceTo(b), 56, 1, true),
    color,
  );
  mesh.position.lerpVectors(a, b, 0.5);
  mesh.quaternion.setFromUnitVectors(
    new V(0, 1, 0),
    b.clone().sub(a).normalize(),
  );
}
function collar(root: Group, face: V, inward: V, locked: boolean) {
  tube(root, face, along(face, inward, DEPTH + 0.03), 1.36, INK);
  tube(root, face, along(face, inward, 0.1), 1.39, locked ? ORANGE : 0x465664);
  const lip = solid(
    root,
    new T.RingGeometry(1.18, 1.39, 56),
    locked ? ORANGE : 0x61707a,
  );
  lip.position.copy(face);
  lip.quaternion.setFromUnitVectors(Z, inward);
  tube(root, face, along(face, inward, DEPTH + 0.025), 1.18, 0x101924);
  const stop = solid(root, new T.RingGeometry(0.99, 1.18, 56), 0x29323a);
  stop.position.copy(along(face, inward, DEPTH));
  stop.quaternion.copy(lip.quaternion);
}
function elbow(
  root: Group,
  from: V,
  axis: V,
  center: V,
  to: V,
  exit: V,
  locked: boolean,
) {
  const back = exit.clone().negate();
  const path = new T.QuadraticBezierCurve3(
    along(from, axis, DEPTH),
    center,
    along(to, back, DEPTH),
  );
  solid(root, new T.TubeGeometry(path, 36, 1.23, 56, false), INK);
  collar(root, from, axis, locked);
  collar(root, to, back, locked);
}
function assembly(root: Group, pose: Pose, locks: Locks) {
  const m = build(pose);
  let firstMesh = root.children.length;
  function mark(part: Part) {
    for (; firstMesh < root.children.length; firstMesh++)
      root.children[firstMesh].userData.part = part;
  }
  const locked = (k: Part) => locks[k] !== "free";
  if (pose.trap !== null) {
    const exit = new V(0, 0, RISE).addScaledVector(m.i, TRAP_FACE);
    const path = new T.CatmullRomCurve3(
      [
        [0, -DEPTH],
        [0.5, -2.25],
        [2.25, -3],
        [4, -2.25],
        [4.5, -DEPTH],
        [4.65, 0.65],
        [5.5, 1.5],
        [TRAP_FACE - DEPTH, RISE],
      ].map(([x, z]) => new V(0, 0, z).addScaledVector(m.i, x)),
    );
    solid(root, new T.TubeGeometry(path, 80, 1.22, 56, false), INK);
    collar(root, new V(), Z.clone().negate(), locked("trap"));
    collar(root, exit, m.i.clone().negate(), locked("trap"));
    mark("trap");
    tube(root, exit, m.start, 1.1875, locked("lead") ? ORANGE : 0x247896);
  } else if (pose.lead != null) {
    const color = locked("lead") ? ORANGE : 0x247896;
    tube(root, new V(), m.start, 1.1875, color);
    tube(root, new V(), m.start, 1.0335, 0x103743);
    solid(root, new T.RingGeometry(1.0335, 1.1875, 56), color);
  }
  mark("lead");
  elbow(root, m.start, m.i, m.first, m.face1, m.v, locked("first"));
  mark("first");
  tube(root, m.face1, m.face2, 1.1875, locked("pipe") ? ORANGE : TEAL);
  mark("pipe");
  elbow(root, m.face2, m.v, m.last, m.face, m.axis, locked("last"));
  mark("last");
  if (pose.tail !== null) {
    const color = locked("tail") ? ORANGE : 0x247896;
    tube(root, m.face, m.point, 1.1875, color);
    tube(root, m.face, m.point, 1.0335, 0x103743);
    const rim = solid(root, new T.RingGeometry(1.0335, 1.1875, 56), color);
    rim.position.copy(m.point);
    rim.quaternion.setFromUnitVectors(Z, m.axis);
  }
  mark("tail");
  return m;
}
function reveal(root: Group, measure: PipeDatums) {
  for (const child of root.children) {
    if (!(child instanceof T.Mesh)) continue;
    if (child.userData.part === measure.part) child.visible = false;
    else {
      child.material.transparent = true;
      child.material.depthWrite = false;
      child.material.opacity = 0.105;
      child.material.side = T.FrontSide;
    }
  }
  const { start, end, cutStart, cutEnd, axis, before, after } = measure;
  const insert = 0xe89628;
  const exposed = 0x007e7d;
  tube(root, cutStart, start, 1.1875, insert);
  tube(root, start, end, 1.1875, exposed);
  tube(root, end, cutEnd, 1.1875, insert);
  tube(root, cutStart, cutEnd, 1.0335, 0x173448);
  for (const [pos, color] of [
    [cutStart, before ? insert : exposed],
    [cutEnd, after ? insert : exposed],
  ] as const) {
    const cap = solid(root, new T.RingGeometry(1.0335, 1.1875, 56), color);
    cap.position.copy(pos);
    cap.quaternion.setFromUnitVectors(Z, axis);
  }
  for (const [face, depth] of [
    [start, before],
    [end, after],
  ] as const) {
    if (!depth) continue;
    const ring = solid(
      root,
      new T.TorusGeometry(1.195, 0.028, 10, 56),
      0xffffff,
    );
    ring.position.copy(face);
    ring.quaternion.setFromUnitVectors(Z, axis);
  }
}
function line(root: Group, ps: V[], color: number, dashed = false) {
  const mat = dashed
    ? new T.LineDashedMaterial({ color, dashSize: 0.18, gapSize: 0.12 })
    : new T.LineBasicMaterial({ color });
  const l = new T.Line(new T.BufferGeometry().setFromPoints(ps), mat);
  l.computeLineDistances();
  root.add(l);
}
function revealFitting(
  root: Group,
  d: FittingDatums,
  tag: (p: V, label: string, kind: string) => void,
) {
  for (const body of root.children) {
    if (!(body instanceof T.Mesh)) continue;
    body.material.transparent = true;
    body.material.depthWrite = false;
    body.material.side = T.FrontSide;
    body.material.opacity = body.userData.part === d.part ? 0.29 : 0.065;
  }
  for (const port of [d.inlet, d.outlet]) {
    const n = new V(...port.normal),
      face = new V(...port.face),
      stop = new V(...port.stop);
    for (const [center, radius, color] of [
      [face, 1.1875, 0x008080],
      [stop, 1.08, 0xef8216],
    ] as const) {
      const ring = solid(
        root,
        new T.TorusGeometry(radius, 0.047, 10, 72),
        color,
      );
      ring.position.copy(center);
      ring.quaternion.setFromUnitVectors(Z, n);
      solid(root, new T.SphereGeometry(0.078, 16, 10), color).position.copy(
        center,
      );
    }
    const label = along(face, n, 1.0);
    line(root, [stop, label], 0x344453);
    tag(
      label,
      port.port === "inlet" ? "IN" : "OUT",
      port.port === "inlet" ? "in" : "out",
    );
    if (d.intersection)
      line(root, [new V(...d.intersection), stop], 0x526677, true);
  }
  if (d.intersection)
    solid(
      root,
      new T.SphereGeometry(0.08, 16, 10),
      0x5434b3,
    ).position.fromArray(d.intersection);
}

function fittingFrame(d: FittingDatums) {
  const a = new V(...d.inlet.normal),
    b = new V(...d.outlet.normal);
  const center = new V(...d.inlet.face).lerp(new V(...d.outlet.face), 0.5);
  const sight = a.clone().cross(b).normalize();
  if (sight.z < 0) sight.negate();
  // A small oblique view makes the two rims readable even on horizontal bends.
  sight.addScaledVector(b.clone().sub(a).normalize(), 0.34).normalize();
  if (d.part === "trap") center.z -= 1.15;
  return {
    center,
    sight,
    span: d.part === "trap" ? 14 : d.model === "321" ? 10 : 8,
  };
}

function clear(root: Group) {
  root.traverse((o) => {
    if (o instanceof T.Mesh || o instanceof T.Line || o instanceof T.Points) {
      o.geometry.dispose();
      o.material.dispose();
    }
  });
  root.clear();
}
export class View {
  private scene = new T.Scene();
  private camera = new T.OrthographicCamera(-10, 10, 10, -10, 0.01, 400);
  private renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  private controls: OrbitControls;
  private root = new T.Group();
  private labels: { el: HTMLElement; p: V }[] = [];
  private samples: Target[] = [];
  private outlet?: OutletGuide;
  private miss?: V;
  showOutlet(
    data: Session,
    previous: Pose | undefined,
    guide?: OutletGuide,
    rejected?: number[],
    alternative?: Pose,
    measure?: PipeDatums | FittingDatums,
  ) {
    const fit = this.outlet?.mode !== guide?.mode;
    this.outlet = guide;
    this.miss =
      rejected && Math.hypot(...rejected) < 40 ? new V(...rejected) : undefined;
    this.show(
      data,
      undefined,
      previous,
      false,
      "auto",
      undefined,
      undefined,
      alternative ? { pose: alternative, active: 1, whole: true } : undefined,
      undefined,
      false,
      measure,
    );
    if (fit) this.preset("keep");
  }
  private bodies: T.Object3D[] = [];
  picking = false;
  private data: Session | undefined;
  private span = 18;
  private bounds = new T.Box3();
  private pending?: Target;
  private segment?: Segment;
  private otherCenter?: V;
  private autofit = true;
  constructor(
    private host: HTMLElement,
    pick: (target: Target) => void,
    inspect: (part?: Part) => void,
  ) {
    const canvas = this.renderer.domElement;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    host.append(canvas);
    this.camera.up.copy(Z);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.addEventListener("start", () => {
      this.autofit = false;
    });
    this.controls.minZoom = 0.25;
    this.controls.maxZoom = 6;
    this.controls.addEventListener("change", () => this.render());
    this.scene.add(this.root, new T.HemisphereLight(0xffffff, 0xc5d1e5, 1.55));
    for (const [x, y, z, strength] of [
      [-6, -8, 8, 2.3],
      [3, 5, 3, 2],
      [6, -2, -3, 0.7],
    ]) {
      const light = new T.DirectionalLight(0xffffff, strength);
      light.position.set(x, y, z);
      this.scene.add(light);
    }
    new ResizeObserver(() => this.resize()).observe(host);
    let x = 0,
      y = 0;
    let dragged = false;
    canvas.onpointermove = (e) => {
      if (e.buttons && Math.hypot(e.clientX - x, e.clientY - y) > 5)
        dragged = true;
    };
    canvas.onpointerdown = (e) => {
      dragged = false;
      x = e.clientX;
      y = e.clientY;
    };
    canvas.onclick = (e) => {
      if (dragged || Math.hypot(e.clientX - x, e.clientY - y) > 5) return;
      const b = canvas.getBoundingClientRect();
      if (this.picking) {
        const ray = new T.Raycaster();
        ray.setFromCamera(
          new T.Vector2(
            (2 * (e.clientX - b.left)) / b.width - 1,
            1 - (2 * (e.clientY - b.top)) / b.height,
          ),
          this.camera,
        );
        inspect(
          ray.intersectObjects(this.bodies, false)[0]?.object.userData.part,
        );
        return;
      }
      let best = 15,
        target: Target | undefined;
      for (const sample of this.samples) {
        const pt = this.screen(sample.point);
        const d = Math.hypot(
          e.clientX - b.left - pt.x,
          e.clientY - b.top - pt.y,
        );
        if (d < best) {
          best = d;
          target = sample;
        }
      }
      if (target) pick(target);
    };
  }
  private screen(p: V) {
    const s = p.clone().project(this.camera);
    return {
      x: ((s.x + 1) * this.host.clientWidth) / 2,
      y: ((1 - s.y) * this.host.clientHeight) / 2,
    };
  }
  private render() {
    this.renderer.render(this.scene, this.camera);
    for (const { el, p } of this.labels) {
      const { x, y } = this.screen(p);
      el.style.left = x + "px";
      el.style.top = y + "px";
    }
  }
  private resize() {
    const w = this.host.clientWidth,
      h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    const k = this.span / Math.min(w, h) / 2;
    Object.assign(this.camera, {
      left: -w * k,
      right: w * k,
      top: h * k,
      bottom: -h * k,
    });
    this.camera.updateProjectionMatrix();
    this.render();
  }
  focusCut(measure: PipeDatums | FittingDatums) {
    const { center, sight, span } =
      "inlet" in measure ? fittingFrame(measure) : cutFrame(measure);
    this.autofit = false;
    this.span = span;
    this.camera.position.copy(center).addScaledVector(sight, 80);
    this.camera.zoom = 1;
    this.controls.target.copy(center);
    this.controls.update();
    this.resize();
  }
  showCut(data: Session, measure: PipeDatums | FittingDatums) {
    this.show(
      data,
      undefined,
      undefined,
      false,
      "auto",
      undefined,
      undefined,
      undefined,
      undefined,
      false,
      measure,
    );
  }
  preset(mode = "iso") {
    if (!this.data) return;
    this.autofit = true;
    const m = build(this.data.pose);
    const box = new T.Box3().setFromPoints([
      new V(),
      m.face1,
      m.face2,
      m.point,
      ...this.samples.map((t) => t.point),
    ]);
    if (this.outlet)
      for (const path of this.outlet.curves)
        for (const pt of path) box.expandByPoint(pt);
    if (this.miss) box.expandByPoint(this.miss);
    if (this.otherCenter) box.expandByPoint(this.otherCenter);
    if (this.data.pose.trap !== null) box.expandByPoint(new V(0, 0, -4));
    if (this.pending && this.pending.point.distanceTo(m.point) < 36)
      box.expandByPoint(this.pending.point);
    if (this.segment) {
      box.expandByPoint(new V(...this.segment.start));
      box.expandByPoint(new V(...this.segment.end));
    }
    this.bounds.copy(box).expandByScalar(0.5);
    const center = box.getCenter(new V());
    const dir =
      mode === "keep"
        ? this.camera.position.clone().sub(this.controls.target).normalize()
        : mode === "top"
          ? new V(0, -0.001, 1)
          : mode === "front"
            ? new V(0, -1, 0)
            : mode === "cone"
              ? new V(-0.5, -1, 1.15)
              : mode === "pair"
                ? new V(-0.48, 1, 1.15)
                : new V(0.47, -1, 0.53);
    this.span = Math.max(14, box.getSize(new V()).length() * 0.89 + 6);
    this.camera.position.copy(center).addScaledVector(dir, 80);
    this.camera.zoom = 1;
    this.controls.target.copy(center);
    this.controls.update();
    this.resize();
  }
  show(
    data: Session,
    target: Target | undefined,
    previous: Pose | undefined,
    map: boolean,
    sweep: Sweep | "auto",
    segment?: Segment,
    selected?: Part,
    overlay?: {
      pose: Pose;
      active: number;
      whole?: boolean;
      lastOnly?: boolean;
    },
    guide?: ReturnType<typeof clocking>,
    showTrialAxis = false,
    measure?: PipeDatums | FittingDatums,
  ) {
    const fit =
      this.segment !== segment ||
      !this.data ||
      (data.pose.trap === null) !== (this.data.pose.trap === null);
    this.data = data;
    this.segment = segment;
    this.pending = target;
    clear(this.root);
    this.labels.forEach((t) => t.el.remove());
    this.labels = [];
    const tag = (p: V, label: string, kind: string) => {
      const el = document.createElement("span");
      el.className = "tag " + kind;
      el.textContent = label;
      this.host.append(el);
      this.labels.push({ el, p });
    };
    const m = assembly(this.root, data.pose, data.locks);
    if (measure && "inlet" in measure) revealFitting(this.root, measure, tag);
    else if (measure) reveal(this.root, measure);
    // Snapshot just the solid parts before drawing the overlay, ghost and map.
    this.bodies = this.root.children.filter((obj) => obj.userData.part);
    if (selected)
      for (const body of this.bodies) {
        if (body.userData.part === selected && body instanceof T.Mesh) {
          body.material.emissive.setHex(0x7651cd);
          body.material.emissiveIntensity = 0.86;
        }
      }
    const grid = new T.GridHelper(100, 100, 0x98b4c1, 0xb8cbd1);
    grid.rotation.x = Math.PI / 2;
    grid.position.z = Math.min(m.point.z - 2, m.last.z - 2, -5);
    grid.material.transparent = true;
    grid.material.opacity = 0.42;
    this.root.add(grid);
    if (!measure) {
      tag(new V(), "IN", "in");
      tag(m.point, "OUT", "out");
    }
    const { rows, caption } = this.outlet
      ? { rows: [], caption: "" }
      : sample(data, sweep);
    this.samples = map ? rows.flat() : [];
    if (this.samples.length) {
      const ps = this.samples.map((s) => s.point);
      for (const row of rows)
        line(
          this.root,
          row.map((s) => s.point),
          rows.length > 1 ? 0x86bebb : 0x008888,
          true,
        );
      this.root.add(
        new T.Points(
          new T.BufferGeometry().setFromPoints(ps),
          new T.PointsMaterial({
            color: 0x008888,
            size: 4 * Math.min(devicePixelRatio, 2),
            sizeAttenuation: false,
          }),
        ),
      );
    }
    if (this.outlet) {
      const circle = this.outlet.mode === "circle";
      for (const path of this.outlet.curves) {
        const wire = new T.Line(
          new T.BufferGeometry().setFromPoints(path),
          new T.LineBasicMaterial({
            color: circle ? 0x6442bf : 0x007267,
            transparent: true,
            opacity: circle
              ? 1
              : this.outlet.mode === "cone"
                ? 0.84
                : this.outlet.mode === "band"
                  ? 0.67
                  : 0.45,
            depthWrite: false,
            depthTest: !circle,
          }),
        );
        this.root.add(wire);
      }
    }
    if (this.miss) {
      const cross = new T.Mesh(
        new T.OctahedronGeometry(0.37),
        new T.MeshBasicMaterial({
          color: 0xc24500,
          transparent: true,
          depthTest: false,
        }),
      );
      cross.position.copy(this.miss);
      this.root.add(cross);
      line(this.root, [m.point, this.miss], ORANGE, true);
      tag(this.miss, this.outlet?.mode === "cone" ? "GOAL" : "MISS", "alt");
    }
    const arrow = new T.ArrowHelper(m.axis, m.point, 1.5, TEAL, 0.4, 0.25);
    // ArrowHelper shares global geometry. Give the disposable scene its own.
    arrow.line.geometry = arrow.line.geometry.clone();
    arrow.cone.geometry = arrow.cone.geometry.clone();
    this.root.add(arrow);
    this.otherCenter = undefined;
    if (overlay) {
      const other = new T.Group();
      const alt = assembly(other, overlay.pose, data.locks);
      this.otherCenter = overlay.lastOnly
        ? alt.point
        : overlay.whole
          ? alt.first
          : alt.last;
      this.root.add(other);
      for (const body of other.children) {
        // Seating comparisons share the inlet and connector axis. Drawing
        // those surfaces twice produces stripes and suggests they moved.
        if (overlay.lastOnly && body.userData.part !== "last")
          body.visible = false;
        if (
          !overlay.whole &&
          (body.userData.part === "trap" || body.userData.part === "lead")
        )
          body.visible = false;
        if (body instanceof T.Mesh) {
          body.material.color.set(0x8455d9);
          body.material.depthWrite = false;
          body.material.transparent = true;
          body.material.opacity = 0.33;
        }
      }
      line(
        this.root,
        [
          ...(overlay.lastOnly
            ? [alt.face2]
            : overlay.whole
              ? [alt.start, alt.first]
              : [alt.first]),
          alt.last,
          alt.point,
          along(alt.point, alt.axis, 1.7),
        ],
        0x6032af,
      );
      if (overlay.whole) {
        line(this.root, [m.first, alt.first], 0x674aae, true);
      } else {
        line(this.root, [m.last, alt.last], 0x674aae, true);
        tag(m.last, String(overlay.active), "in");
        tag(alt.last, String(3 - overlay.active), "alt");
      }
    }
    if (previous) {
      const old = build(previous);
      if (showTrialAxis) {
        // A small roll can hide the whole preview inside the solid hub.
        const end = along(old.point, old.axis, 3.5);
        this.otherCenter = end;
        tube(this.root, old.point, end, 0.056, 0x1a6db1);
        tag(end, "TRIAL", "clockZero");
      }
      const trace = new T.Group();
      this.root.add(trace);
      assembly(trace, previous, data.locks);
      trace.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.material.transparent = true;
          o.material.opacity = showTrialAxis ? 0.36 : 0.105;
          o.material.depthWrite = false;
          o.material.color.set(0x4175ad);
        }
      });
      line(
        this.root,
        [old.start, old.first, old.last, old.point],
        0x507fab,
        true,
      );
    }
    if (segment) {
      const a = new V(...segment.start),
        b = new V(...segment.end);
      line(this.root, [a, b], INK, true);
      tag(a, "A", "target");
      tag(b, "B", "target");
      for (const [lo, hi] of segment.geometric ?? []) {
        tube(
          this.root,
          new V(...position(segment, lo)),
          new V(...position(segment, hi)),
          0.065,
          0x879bac,
        );
      }
      for (const [lo, hi] of segment.spans) {
        const start = new V(...position(segment, lo)),
          end = new V(...position(segment, hi));
        tube(this.root, start, end, 0.105, 0x7253cf);
        for (const v of [start, end])
          solid(
            this.root,
            new T.SphereGeometry(0.19, 14, 10),
            0x7253cf,
          ).position.copy(v);
      }
    }
    if (target) {
      const to = along(target.point, target.axis.clone().normalize(), 1.7);
      line(this.root, [m.point, target.point], ORANGE, true);
      line(this.root, [target.point, to], ORANGE);
      const ring = solid(
        this.root,
        new T.TorusGeometry(1.46, 0.045, 10, 56),
        ORANGE,
      );
      ring.position.copy(target.point);
      ring.quaternion.setFromUnitVectors(Z, target.axis.clone().normalize());
      tag(to, "TARGET", "target");
    }
    if (guide) {
      const { origin, zero, inlet, toward, clockwise } = guide;
      const ring = (angle: number, radius: number) =>
        along(origin, zero.clone().applyAxisAngle(inlet, angle), radius);
      const angle = (clockwise * Math.PI) / 180;
      const blue = 0x147ebc,
        amber = 0xe76312;
      line(
        this.root,
        Array.from({ length: 73 }, (_, i) => ring((i * Math.PI) / 36, 2.15)),
        0x668898,
      );
      for (let i = 0; i < 12; i++)
        line(
          this.root,
          [ring((i * Math.PI) / 6, 2), ring((i * Math.PI) / 6, 2.28)],
          0x567483,
        );
      tube(
        this.root,
        along(origin, zero, 1.36),
        along(origin, zero, 2.65),
        0.065,
        blue,
      );
      tube(
        this.root,
        along(origin, toward, 1.4),
        along(origin, toward, 2.32),
        0.085,
        amber,
      );
      if (Math.abs(angle) > 1e-6) {
        const steps = Math.ceil(Math.abs(clockwise) / 4);
        const curve = new T.CatmullRomCurve3(
          Array.from({ length: Math.max(2, steps) + 1 }, (_, i) =>
            ring((angle * i) / Math.max(2, steps), 2.15),
          ),
        );
        solid(
          this.root,
          new T.TubeGeometry(curve, Math.max(2, steps), 0.046, 8, false),
          amber,
        );
      }
      tag(
        along(origin, zero, 3.08),
        guide.part === "first" ? "1 · ZERO" : "2 · ZERO",
        "clockZero",
      );
    }
    if (fit) this.preset();
    else if (
      this.autofit &&
      [
        m.point,
        ...(this.miss ? [this.miss] : []),
        ...(this.otherCenter ? [this.otherCenter] : []),
        ...this.samples.map((t) => t.point),
        ...(target && target.point.distanceTo(m.point) < 36
          ? [target.point]
          : []),
      ].some((pt) => !this.bounds.containsPoint(pt))
    )
      this.preset("keep");
    else this.render();
    return caption;
  }
}

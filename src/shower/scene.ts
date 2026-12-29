import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { Vector3 as V } from "three";
import type { Layout, PipeId } from "./layout";
import { RISE, TRAP_FACE, DEPTH } from "../reach/model";
export type View = "iso" | "plan" | "drain" | "vent" | "return" | "all";
const y = new V(0, 1, 0),
  dark = 0x273c50,
  blue = 0x2182c0,
  teal = 0x067e74,
  gold = 0xc98426,
  red = 0xd44322;
const along = (start: V, axis: V, d: number) =>
  start.clone().addScaledVector(axis, d);
function put(root: T.Group, g: T.BufferGeometry, c: number, opacity = 1) {
  const mesh = new T.Mesh(
    g,
    new T.MeshStandardMaterial({
      color: c,
      roughness: 0.6,
      metalness: 0.05,
      side: T.DoubleSide,
      transparent: opacity < 1,
      opacity,
      depthWrite: opacity === 1,
    }),
  );
  root.add(mesh);
  return mesh;
}
function line(root: T.Group, a: V, b: V, r: number, c: number) {
  const d = b.clone().sub(a);
  if (d.lengthSq() < 1e-15) return;
  const mesh = put(root, new T.CylinderGeometry(r, r, d.length(), 36), c);
  mesh.position.copy(a).lerp(b, 0.5);
  mesh.quaternion.setFromUnitVectors(y, d.normalize());
}
function outline(root: T.Group, points: V[], color: number, overlay = false) {
  const item = new T.Line(
    new T.BufferGeometry().setFromPoints(points),
    new T.LineBasicMaterial({
      color,
      transparent: true,
      opacity: 0.82,
      depthTest: !overlay,
    }),
  );
  if (overlay) item.renderOrder = 5;
  root.add(item);
}
function circle(root: T.Group, p: V, r: number, c: number) {
  outline(
    root,
    Array.from({ length: 97 }, (_, i) =>
      p
        .clone()
        .add(
          new V(
            Math.cos((i * Math.PI) / 48) * r,
            0,
            Math.sin((i * Math.PI) / 48) * r,
          ),
        ),
    ),
    c,
    true,
  );
}
const color: Record<PipeId, number> = {
  drop: teal,
  arm: teal,
  branch: teal,
  before: dark,
  after: dark,
  vent: blue,
  lower: blue,
  link: blue,
  upper: blue,
  stack: blue,
};
function makeDeck(root: T.Group, l: Layout, visible: boolean) {
  const deck = l.job.site.members[0];
  const { min, max } = deck.box;
  const shape = new T.Shape();
  shape.moveTo(min.x, -min.z);
  shape.lineTo(max.x, -min.z);
  shape.lineTo(max.x, -max.z);
  shape.lineTo(min.x, -max.z);
  shape.closePath();
  l.openings.forEach((o) => {
    const { bore } = o,
      c = bore.center;
    const hole = new T.Path();
    hole.absarc(c.x, -c.z, bore.diameterIn / 2, 0, Math.PI * 2, false);
    shape.holes.push(hole);
    for (const y of [min.y, max.y])
      circle(
        root,
        new V(c.x, y, c.z),
        bore.diameterIn / 2,
        o.diameterMargin < -1e-9 ? red : teal,
      );
    if (o.centerShift > 0.04)
      outline(root, [o.pierce, new V().copy(c)], red, true);
  });
  if (!visible) return;
  const panel = put(
    root,
    new T.ExtrudeGeometry(shape, {
      depth: deck.thicknessIn,
      bevelEnabled: false,
      curveSegments: 36,
    }),
    0xe9dbbc,
    0.09,
  );
  panel.rotation.x = -Math.PI / 2;
  panel.position.y = min.y;
  outline(
    root,
    [
      new V(min.x, 0, min.z),
      new V(max.x, 0, min.z),
      new V(max.x, 0, max.z),
      new V(min.x, 0, max.z),
      new V(min.x, 0, min.z),
    ],
    0xb1aa96,
  );
}
function makePipes(root: T.Group, l: Layout, highlight?: PipeId) {
  const { inlet, k, b } = l.f;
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
    ].map(([x, z]) => along(along(inlet, k, -z), b, x)),
  );
  put(root, new T.TubeGeometry(path, 64, 1.22, 40, false), dark);
  for (const p of l.pipes) {
    const r = p.od / 2;
    const c =
      p.id === highlight || (p.id === "stack" && l.options.held)
        ? gold
        : p.gap < 0
          ? red
          : color[p.id];
    if (p.gap > 0) line(root, p.first, p.last, r, c);
    if (p.entry) {
      if (p.id !== "arm") line(root, p.from, p.a, r + 0.035, dark);
      line(root, p.a, p.first, r + 0.17, p.gap < 0 ? red : dark);
      line(root, p.first, along(p.first, p.axis, -0.09), r + 0.19, c);
    }
    if (p.exit) {
      if (p.id !== "drop") line(root, p.z, p.to, r + 0.035, dark);
      line(root, p.last, p.z, r + 0.17, p.gap < 0 ? red : dark);
      line(root, p.last, along(p.last, p.axis, 0.09), r + 0.19, c);
    }
  }
}
function dispose(group: T.Group) {
  group.traverse((o) => {
    if (o instanceof T.Mesh || o instanceof T.Line) {
      o.geometry.dispose();
      for (const m of [o.material].flat()) m.dispose();
    }
  });
  group.clear();
}

export function createScene(el: HTMLElement) {
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 500);
  const renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  el.append(renderer.domElement);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = false;
  controls.minZoom = 0.35;
  controls.maxZoom = 12;
  const root = new T.Group();
  const sun = new T.DirectionalLight(0xffffff, 2.25);
  sun.position.set(-15, 36, 18);
  scene.add(root, new T.HemisphereLight(0xffffff, 0xcbd4da, 2), sun);
  let span = 39;
  const tags = document.createElement("div");
  tags.className = "tags";
  el.append(tags);
  let labels: { text: string; pt: V }[] = [];
  function draw() {
    renderer.render(scene, camera);
    const used: number[][] = [];
    labels.forEach(({ pt }, i) => {
      const v = pt.clone().project(camera),
        tag = tags.children[i] as HTMLElement;
      const x = ((1 + v.x) * el.clientWidth) / 2,
        top = ((1 - v.y) * el.clientHeight) / 2;
      tag.style.left = x + "px";
      tag.style.top = top + "px";
      tag.hidden =
        x < 45 ||
        x > el.clientWidth - 45 ||
        top < 20 ||
        top > el.clientHeight - 20 ||
        used.some(([a, b]) => Math.abs(x - a) < 93 && Math.abs(top - b) < 28);
      if (!tag.hidden) used.push([x, top]);
    });
  }
  function resize() {
    const w = el.clientWidth,
      h = el.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    const d = (span / 2) * Math.max(1, (1.24 * h) / w);
    camera.left = (-d * w) / h;
    camera.right = (d * w) / h;
    camera.top = d;
    camera.bottom = -d;
    camera.updateProjectionMatrix();
    draw();
  }
  controls.addEventListener("change", draw);
  const observer = new ResizeObserver(resize);
  observer.observe(el);
  return (
    l: Layout,
    view: View,
    deck: boolean,
    highlight?: PipeId,
    reset = true,
  ) => {
    dispose(root);
    if (view === "vent") {
      // Show only the section through the slab. Projecting the entire tilted
      // riser into plan would mistake its upper end for a collision.
      const o = l.openings[1],
        mid = o.pierce;
      const rise = l.job.site.members[0].thicknessIn / (2 * l.f.q.y);
      line(
        root,
        along(mid, l.f.q, -rise),
        along(mid, l.f.q, rise),
        o.od / 2,
        blue,
      );
    } else makePipes(root, l, highlight);
    makeDeck(root, l, deck);
    const { f } = l;
    const common = new V(22, -3, 25);
    const ret = f.bends.length === 4;
    const [first, second, third, fourth] = f.bends;
    const views: Record<View, [V, V, number]> = {
      iso: [common, new V(-0.57, 0.54, 1), 36],
      plan: [common, new V(0, 1, 0), 36],
      drain: [f.inlet, new V(0.95, 0.3, -1), 18],
      vent: [new V(22, 0, 22), new V(0, 1, 0), 6.5],
      return: ret
        ? [
            first.clone().lerp(fourth, 0.5),
            new V(-0.88, 0.28, -1),
            fourth.y - first.y + 11,
          ]
        : [common, new V(-0.57, 0.54, 1), 36],
      all: [new V(21, 30, 22), new V(-0.7, 0.18, 1), 92],
    };
    const [target, eye, extent] = views[view];
    span = extent;
    const [drain, vent] = l.job.site.openings;
    labels = [
      { text: "Shower", pt: new V().copy(drain.center).add(new V(-1, 2, -2)) },
      { text: "Vent", pt: new V().copy(vent.center).add(new V(2, 3, 0)) },
      { text: "3″ main", pt: f.start.clone().add(new V(5, -3, 0)) },
      { text: "Wye", pt: f.join.clone().add(new V(3, -3, 0)) },
      { text: "Trap", pt: f.inlet.clone().add(new V(1, -5, 1)) },
      { text: "Stack", pt: f.stack.clone().add(new V(0, 4, 0)) },
    ];
    if (view === "vent") labels = [];
    if (view === "return" && ret)
      labels = [first, second, third, fourth].map((pt, i) => ({
        text: "45° · " + (i + 1),
        pt: pt
          .clone()
          .add(
            new V(i === 0 || i === 3 ? -3 : 3, 0, i === 0 || i === 3 ? 3 : -3),
          ),
      }));
    if (view === "plan") labels[2].pt.z += 4;
    tags.replaceChildren(
      ...labels.map(({ text }) => {
        const node = document.createElement("span");
        node.textContent = text;
        return node;
      }),
    );
    if (reset) {
      camera.position.copy(target).addScaledVector(eye.normalize(), 160);
      camera.up.set(0, 1, 0);
      if (view === "plan" || view === "vent") camera.up.set(0, 0, -1);
      camera.zoom = 1;
      controls.target.copy(target);
      camera.lookAt(target);
      controls.update();
    }
    resize();
  };
}

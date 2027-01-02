import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Vec3 } from "../types";
import type { Site, Result } from "./model";
import { at, unit } from "./geometry";
import { add, sub, mul, dist, v } from "../geom";
import { PIPE_OD } from "../data/fittings";
import { hubDepth } from "../route-fit";

type Handle = {
  tab: "Sections" | "Fittings" | "Bores" | "Terminals";
  index: number;
};
const P = (p: Vec3) => new T.Vector3(p.x, p.y, p.z);
const up = P(v(0, 1, 0));
const C = {
  flow: 0x175c85,
  air: 0x059884,
  cap: 0xf09942,
  accent: 0x9b49ce,
  bad: 0xc24834,
  wood: 0xaf8e63,
};
export function viewport(frame: HTMLElement, pick: (ref: Handle) => void) {
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 5000);
  const render = new T.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  });
  render.setPixelRatio(Math.min(2, devicePixelRatio));
  render.outputColorSpace = T.SRGBColorSpace;
  const canvas = render.domElement;
  frame.prepend(canvas);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = false;
  controls.minZoom = 0.25;
  controls.maxZoom = 25;
  const key = new T.DirectionalLight(0xfff4e5, 2.15);
  key.position.set(-40, 100, 65);
  const rim = new T.DirectionalLight(0xe4f3ff, 1.5);
  rim.position.set(80, 55, -70);
  scene.add(new T.HemisphereLight(0xffffff, 0xc9dfeb, 1.65), key, rim);
  const group = new T.Group(),
    members = new T.Group(),
    shells = new T.Group();
  scene.add(group, members, shells);
  let targets: T.Mesh[] = [],
    labels: { el: HTMLElement; at: T.Vector3 }[] = [];
  let look = "orbit",
    box = new T.Box3(),
    selected: Handle | undefined;
  let drawNames = true;
  function flush() {
    for (const g of [group, members, shells]) {
      g.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.LineSegments) {
          o.geometry.dispose();
          o.material.dispose();
        }
      });
      g.clear();
    }
    targets = [];
    for (const l of labels) l.el.remove();
    labels = [];
  }
  function paint() {
    render.render(scene, camera);
    const used: { x: number; y: number; w: number }[] = [];
    for (const l of labels) {
      const p = l.at.clone().project(camera);
      const x = ((1 + p.x) * frame.clientWidth) / 2,
        y = ((1 - p.y) * frame.clientHeight) / 2;
      const w = l.el.textContent!.length * 3.5 + 8;
      l.el.hidden =
        !drawNames ||
        x < w ||
        x > frame.clientWidth - w ||
        y < 25 ||
        y > frame.clientHeight - 4 ||
        used.some((a) => Math.abs(a.x - x) < a.w + w && Math.abs(a.y - y) < 25);
      if (!l.el.hidden) used.push({ x, y, w });
      l.el.style.left = x + "px";
      l.el.style.top = y + "px";
    }
  }
  function fit(view = look) {
    look = view;
    const width = Math.max(frame.clientWidth, 1),
      height = Math.max(frame.clientHeight, 1),
      ratio = width / height;
    render.setSize(width, height);
    if (box.isEmpty()) return;
    const center = box.getCenter(new T.Vector3());
    const eye =
      view === "plan"
        ? v(0, 1, 0)
        : view === "side"
          ? v(1, 0, 0)
          : view === "front"
            ? v(0, 0, 1)
            : v(0.8, 0.85, 1.25);
    camera.up.set(0, view === "plan" ? 0 : 1, view === "plan" ? -1 : 0);
    camera.position.copy(center).addScaledVector(P(eye).normalize(), 900);
    camera.zoom = 1;
    controls.target.copy(center);
    camera.lookAt(center);
    camera.updateMatrixWorld();
    const b = box
      .clone()
      .applyMatrix4(camera.matrixWorldInverse)
      .getSize(new T.Vector3());
    const half = Math.max(3, b.y / 2, b.x / (2 * ratio)) * 1.2;
    camera.left = -half * ratio;
    camera.right = half * ratio;
    camera.top = half;
    camera.bottom = -half;
    camera.updateProjectionMatrix();
    controls.update();
    paint();
  }
  controls.addEventListener("change", paint);
  new ResizeObserver(() => fit()).observe(frame);
  const down = new T.Vector2();
  canvas.addEventListener("pointerdown", (e) => down.set(e.clientX, e.clientY));
  canvas.addEventListener("pointerup", (e) => {
    if (down.distanceTo(new T.Vector2(e.clientX, e.clientY)) > 5) return;
    const rect = canvas.getBoundingClientRect(),
      ray = new T.Raycaster();
    ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        1 - ((e.clientY - rect.top) / rect.height) * 2,
      ),
      camera,
    );
    const hit = ray.intersectObjects(targets, false)[0];
    if (hit) pick(hit.object.userData.ref);
  });
  function label(at: Vec3, text: string, kind = "") {
    const el = document.createElement("span");
    el.className = "label " + kind;
    el.textContent = text;
    frame.append(el);
    labels.push({ el, at: P(at) });
  }
  function shape(
    geometry: T.BufferGeometry,
    at: Vec3,
    color: number,
    ref?: Handle,
    parent = group,
    opacity = 1,
  ) {
    const s = new T.Mesh(
      geometry,
      new T.MeshStandardMaterial({
        color,
        roughness: 0.55,
        metalness: 0.08,
        opacity,
        transparent: opacity < 1,
        depthWrite: opacity === 1,
      }),
    );
    s.position.copy(P(at));
    s.userData = { ref, color };
    if (ref) targets.push(s);
    parent.add(s);
    return s;
  }
  function stick(
    a: Vec3,
    b: Vec3,
    r: number,
    c: number,
    ref?: Handle,
    parent = group,
    opacity = 1,
  ) {
    const d = dist(a, b);
    if (d < 1e-7) return;
    const s = shape(
      new T.CylinderGeometry(r, r, d, 32),
      mul(add(a, b), 0.5),
      c,
      ref,
      parent,
      opacity,
    );
    s.quaternion.setFromUnitVectors(up, P(unit(a, b)));
  }
  function ball(
    a: Vec3,
    r: number,
    c: number,
    ref?: Handle,
    parent = group,
    opacity = 1,
  ) {
    shape(new T.SphereGeometry(r, 24, 18), a, c, ref, parent, opacity);
  }
  function show(
    site: Site,
    r: Result | undefined,
    blocked: string[],
    reset = true,
  ) {
    flush();
    box = new T.Box3();
    const endpoints: Site["sources"] = [
      ...site.sources,
      site.out,
      ...(site.ventOut ? [{ ...site.ventOut, vent: true }] : []),
    ];
    const points = [
      ...endpoints.map((p) => p.point),
      ...(r?.legs.flatMap((l) => [l.a, l.b]) ?? []),
    ];
    for (const p of points) box.expandByPoint(P(p));
    box.expandByScalar(2);
    const bounds = box.clone();
    for (const b of site.wood) {
      const d = sub(b.max, b.min),
        mid = mul(add(b.min, b.max), 0.5);
      const danger =
        blocked.some((m) => m.includes(b.id + " ")) ||
        !!r?.conflicts.some((m) => m.startsWith(b.id + " "));
      const color = danger ? C.bad : C.wood;
      const mesh = shape(
        new T.BoxGeometry(d.x, d.y, d.z),
        mid,
        color,
        undefined,
        members,
        danger ? 0.4 : 0.112,
      );
      const edges = new T.LineSegments(
        new T.EdgesGeometry(mesh.geometry),
        new T.LineBasicMaterial({
          color,
          transparent: true,
          opacity: danger ? 0.96 : 0.42,
          depthWrite: false,
        }),
      );
      edges.position.copy(mesh.position);
      members.add(edges);
      if (danger) label(mid, b.id, "missing");
      if (!site.floor || danger) {
        box.expandByPoint(P(b.min));
        box.expandByPoint(P(b.max));
      }
    }
    const center = bounds.getCenter(new T.Vector3());
    const size = Math.max(
      12,
      bounds.max.x - bounds.min.x,
      bounds.max.z - bounds.min.z,
      bounds.max.y - bounds.min.y,
    );
    const grid = new T.GridHelper(2 * size, 32, 0x9bb4bd, 0xadc2c7);
    grid.position.set(center.x, bounds.min.y - 1, center.z);
    grid.material.transparent = true;
    grid.material.opacity = 0.45;
    members.add(grid);
    for (const [index, p] of endpoints.entries()) {
      const connected = !!r?.legs.some((l) => l.from === p.id || l.to === p.id);
      const color = !connected ? C.bad : p.vent ? C.air : C.flow;
      const ref: Handle = { index, tab: "Terminals" };
      ball(p.point, PIPE_OD[p.size] / 2 + 0.06, color, ref);
      label(
        p.point,
        p.id + "  " + p.size + "″",
        connected ? (p.vent ? "vent" : "") : "missing",
      );
      if (!connected && p.axis) {
        const u = P(p.axis).normalize(),
          tip = P(p.point).addScaledVector(u, 4);
        stick(p.point, tip, 0.13, C.bad, ref);
      }
      if (p.fixture === "closet") {
        stick(
          at(p.point, v(0, 1, 0), -0.22),
          at(p.point, v(0, 1, 0), 0.22),
          3.4,
          color,
          ref,
        );
      }
    }
    if (r) {
      const ids = [
        ...r.bends.map((b) => b.id),
        ...r.joins.map((j) => "@" + j.child),
        ...r.increasers.map((i) => "@@" + i.from),
      ];
      for (const [index, l] of r.legs.entries()) {
        const u = unit(l.a, l.b),
          d = dist(l.a, l.b),
          radius = PIPE_OD[l.size] / 2;
        const color = l.vent ? C.air : C.flow,
          ref: Handle = { index, tab: "Sections" };
        const n1 = at(l.a, u, l.start),
          n2 = at(l.b, u, -l.end);
        stick(n1, n2, radius, color, ref);
        if (l.exposed > 3 * radius) {
          const tip = shape(
            new T.ConeGeometry(radius * 1.12, radius * 1.6, 24),
            at(n1, u, l.exposed * 0.56),
            l.vent ? 0x78dbbd : 0x6db3cf,
            ref,
          );
          tip.quaternion.setFromUnitVectors(
            up,
            P(u).multiplyScalar(l.vent ? -1 : 1),
          );
        }
        for (const [id, from, to, isFirst] of [
          [l.from, l.start, n1, true],
          [l.to, l.end, n2, false],
        ] as const) {
          if (from <= 0) continue;
          const i = ids.indexOf(id),
            handle: Handle = { tab: "Fittings", index: i };
          const bend = r.bends[i];
          const c = r.conflicts.some((m) => m.includes(id)) ? C.bad : C.cap;
          const axis = mul(u, isFirst ? -1 : 1);
          const inner = at(to, axis, Math.min(hubDepth[l.size], from));
          stick(to, inner, radius + 0.21, c, handle);
          stick(to, at(to, axis, 0.12), radius + 0.26, 0xa3541f, handle);
          if (!bend || bend.trap) {
            stick(inner, isFirst ? l.a : l.b, radius + 0.04, c, handle);
            ball(isFirst ? l.a : l.b, radius + 0.04, c, handle);
          } else if (isFirst) {
            const before = r.legs.find((e) => e.to === id)!;
            const start = at(
              l.a,
              unit(l.a, before.a),
              before.end - hubDepth[before.size],
            );
            const curve = new T.QuadraticBezierCurve3(
              P(start),
              P(l.a),
              P(inner),
            );
            shape(
              new T.TubeGeometry(curve, 20, radius + 0.035, 20, false),
              v(0, 0, 0),
              c,
              handle,
            );
          }
        }
        if (d > 24 && l.vent && l.from === "Vent")
          label(at(l.a, u, d / 2), "Vent", "vent");
      }
      for (const [i, o] of r.bends.entries())
        if (o.trap) {
          const shell = r.shells.find(
            (s) => s.node === o.id && s.a.y < s.b.y && s.b.y - s.a.y > 1,
          );
          if (shell)
            stick(shell.a, shell.b, shell.radius, C.cap, {
              tab: "Fittings",
              index: i,
            });
        }
      for (const j of r.joins)
        label(j.point, "#" + j.part + " · " + j.sizes, "fitting");
      for (const i of r.increasers)
        label(i.point, "#102 · " + i.before + "→" + i.after, "fitting");
      for (const [index, h] of r.bores.entries()) {
        const c = shape(
          new T.TorusGeometry(h.diameter / 2, 0.125, 8, 36),
          h.at,
          0x09897b,
          { index, tab: "Bores" },
          members,
        );
        c.quaternion.setFromUnitVectors(P(v(0, 0, 1)), P(h.axis));
      }
      for (const s of r.shells) {
        if (s.role === "body")
          ball(s.a, s.radius, 0x6b5381, undefined, shells, 0.26);
        else stick(s.a, s.b, s.radius, 0x6b5381, undefined, shells, 0.3);
      }
    }
    selected = undefined;
    if (reset) fit("orbit");
    else paint();
  }
  function select(ref?: Handle) {
    selected = ref;
    for (const t of targets) {
      const hit =
        selected &&
        t.userData.ref.index === selected.index &&
        t.userData.ref.tab === selected.tab;
      (t.material as T.MeshStandardMaterial).color.setHex(
        hit ? C.accent : t.userData.color,
      );
    }
    paint();
  }
  function focus() {
    if (!selected) return;
    const subset = new T.Box3();
    for (const t of targets) {
      if (
        t.userData.ref.tab === selected.tab &&
        t.userData.ref.index === selected.index
      )
        subset.expandByObject(t);
    }
    if (subset.isEmpty()) return;
    const full = box;
    box = subset.expandByScalar(4);
    fit();
    box = full;
  }
  shells.visible = false;
  return {
    show,
    fit,
    focus,
    select,
    visible: (showWood: boolean, showNames: boolean, showShells: boolean) => {
      members.visible = showWood;
      drawNames = showNames;
      shells.visible = showShells;
      paint();
    },
  };
}

import { tracer, originalGuide } from "./flow";
import * as T from "three";
import { Vector3 as V } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { at, type Id, type Analysis as Result } from "./model";
import { plumbing, type Part } from "./pvc";
import { timber } from "./wood";

export const views = {
  overview: "Overview",
  wall: "Wall",
  below: "Below floor",
  plate: "Plate",
  joist: "Joist",
  full: "Full",
};
export type View = keyof typeof views;
export type Layer = "cut" | "full" | "off";

function dispose(group: T.Group) {
  group.traverse((o) => {
    if (o instanceof T.Mesh || o instanceof T.Line) {
      o.geometry.dispose();
      o.material.dispose();
    }
  });
  group.removeFromParent();
}
export function viewport(
  el: HTMLElement,
  onPick: (part: Part) => void,
  onView: (view: View) => void,
) {
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 550);
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  const canvas = renderer.domElement;
  canvas.setAttribute(
    "aria-label",
    "Orbit the lavatory rough-in. Select a pipe or fitting to inspect it.",
  );
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  // The directional light and timber stay still during orbit and flow.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  el.prepend(canvas);
  const ctl = new OrbitControls(camera, canvas);
  ctl.minZoom = 0.32;
  ctl.maxZoom = 15;
  ctl.enableDamping = false;
  const key = new T.DirectionalLight(0xfff6e8, 2.12);
  key.position.set(69, 89, 66);
  key.target.position.set(20, 16, 16);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, {
    left: -58,
    right: 58,
    top: 58,
    bottom: -58,
    near: 2,
    far: 175,
  });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias = 0.052;
  key.shadow.bias = -0.00012;
  key.shadow.radius = 3;
  const rim = new T.DirectionalLight(0xd0eaff, 1.35);
  rim.position.set(-30, 24, -60);
  const fill = new T.HemisphereLight(0xe0edff, 0xbaaca4, 1.66);
  scene.add(key, key.target, rim, fill);
  const grid = new T.GridHelper(192, 32, 0x71919d, 0x71919d);
  grid.material.transparent = true;
  grid.material.opacity = 0.12;
  grid.material.depthWrite = false;
  grid.position.set(24, -12.15, 18);
  scene.add(grid);
  const labels = document.createElement("div");
  labels.className = "labels";
  el.append(labels);
  let result: Result,
    pipes = new T.Group(),
    wood = new T.Group(),
    rings = new T.Group();
  let layer: Layer = "cut",
    mode: View = "overview",
    showLabels = true;
  let w = 0,
    h = 0,
    spanY = 1,
    spanX = 1;
  function framing() {
    renderer.shadowMap.needsUpdate = true;
    dispose(wood);
    dispose(rings);
    wood = new T.Group();
    rings = new T.Group();
    scene.add(wood, rings);
    if (layer === "off") return;
    const { members, openings } = result.job.site;
    for (const m of members) {
      if (mode === "below" && layer === "cut" && m.kind !== "joist") continue;
      const o = openings.find((h) => h.memberId === m.id);
      const mesh = timber(m, o, layer === "cut");
      wood.add(mesh);
      if (!o) continue;
      const status = result.bores.find((b) => b.bore.id === o.id)!;
      for (const s of [1, -1]) {
        const ring = new T.Mesh(
          new T.TorusGeometry(o.diameterIn / 2, 0.045, 10, 80),
          new T.MeshBasicMaterial({
            color: status.ok
              ? 0x16b78e
              : status.radialGap < 0
                ? 0xfe483d
                : 0xffa826,
          }),
        );
        ring.position.copy(o.center);
        ring.position[o.axis === "x" ? "x" : "y"] +=
          s * (m.thicknessIn / 2 + 0.008);
        if (o.axis === "x") ring.rotation.y = Math.PI / 2;
        else ring.rotation.x = Math.PI / 2;
        rings.add(ring);
      }
    }
  }
  type Tag = { p: V; el: HTMLButtonElement; dx: number; dy: number };
  let tags: Tag[] = [];
  let flow: ReturnType<typeof tracer> | null = null,
    request = 0;
  let guide: T.Group | undefined;
  function compare(base: Result | null) {
    if (!base && guide) {
      dispose(guide);
      guide = undefined;
    }
    if (base && !guide) {
      guide = originalGuide(base);
      scene.add(guide);
    }
    render();
  }
  function trace(on: boolean) {
    if (flow) dispose(flow.group);
    cancelAnimationFrame(request);
    flow = on ? tracer(result) : null;
    if (!flow) {
      render();
      return;
    }
    scene.add(flow.group);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const step = (time: number) => {
      if (!flow) return;
      flow.step(time);
      if (!pending) renderer.render(scene, camera);
      if (!reduced) request = requestAnimationFrame(step);
    };
    step(performance.now());
  }

  function annotations() {
    labels.replaceChildren();
    tags = [];
    const { pipe: p, centers: c, bores } = result;
    function add(
      anchor: V,
      text: string,
      dx: number,
      dy: number,
      click: () => void,
      tone = "",
    ) {
      const el = document.createElement("button");
      el.className = "tag " + tone;
      el.innerHTML = "<i></i><span>" + text + "</span>";
      el.onclick = click;
      labels.append(el);
      tags.push({ p: anchor, el, dx, dy });
    }
    const name = (id: Part, p: V, title: string, dx: number, dy: number) =>
      add(p, title, dx, dy, () => onPick(id));
    const bore = (i: number, title: string, dx: number, dy: number) => {
      const o = bores[i];
      add(
        new V().copy(o.bore.center),
        title,
        dx,
        dy,
        () => onView(i === 2 ? "joist" : "plate"),
        o.ok ? "pass" : o.radialGap < 0 ? "bad" : "warn",
      );
    };
    if (mode === "overview" || mode === "full") {
      name("stub", p.stub.a, "Lavatory", -46, -26);
      name(
        "vent",
        at(c.T, p.vent.axis, mode === "full" ? 43 : 6),
        "Vent",
        38,
        -22,
      );
      bore(1, "Floor drop", 42, -26);
      bore(2, "Joist", -34, 28);
      name("J", c.J, "45° wye", 48, -24);
    } else if (mode === "wall") {
      name("stub", p.stub.a, "2″ stub", -30, 30);
      name("T", c.T, "Vent tee", 32, -45);
      name("H", c.H, "90°", 44, -24);
      bore(1, "Bottom plate", 42, -26);
    } else if (mode === "below") {
      name("S", c.S, "Long sweep", 45, -27);
      name("J", c.J, "45° wye", 40, 28);
      name(
        "lead",
        p.lead.first.clone().lerp(p.lead.last, 0.68),
        "3″ main",
        28,
        35,
      );
      bore(2, "Joist", -38, -22);
    } else if (mode === "plate") {
      bore(1, "Plate", 48, -45);
      bore(0, "Subfloor", -54, 25);
      name("S", c.S, "Sweep", 35, 14);
    } else {
      bore(2, "Joist bore", 45, -42);
      name("lead", new V(13, -5.27, 30), "3″ main", 25, 35);
    }
  }
  let pending = false;
  function render() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(draw);
  }
  function draw() {
    pending = false;
    if (!w || !h) return;
    renderer.render(scene, camera);
    labels.hidden = !showLabels;
    if (!showLabels) return;
    const anchors = tags.map(({ p, el, dx, dy }) => {
      const ndc = p.clone().project(camera);
      const x = (w * (ndc.x + 1)) / 2,
        y = (h * (1 - ndc.y)) / 2;
      const s = w < 550 ? 0.64 : 1;
      const sx = dx * s,
        sy = dy * s;
      el.style.left = x + "px";
      el.style.top = y + "px";
      el.style.setProperty("--l", Math.hypot(sx, sy) + "px");
      el.style.setProperty("--a", Math.atan2(sy, sx) + "rad");
      const span = el.lastElementChild as HTMLElement;
      span.style.transform =
        "translate(" +
        sx +
        "px," +
        sy +
        "px) translate(" +
        (sx > 0 ? "0" : "-100%") +
        ",-50%)";
      return { x, y, span, el };
    });
    const used: DOMRect[] = [],
      outer = labels.getBoundingClientRect();
    for (const { span, x, y, el } of anchors) {
      const rect = span.getBoundingClientRect();
      const visible =
        x >= 0 &&
        x < w &&
        y >= 0 &&
        y < h &&
        rect.left > outer.left + 6 &&
        rect.right < outer.right - 6 &&
        rect.top > outer.top + 48 &&
        rect.bottom < outer.bottom - 58 &&
        !used.some(
          (r) =>
            r.left < rect.right &&
            r.right > rect.left &&
            r.top < rect.bottom &&
            r.bottom > rect.top,
        );
      el.style.visibility = visible ? "visible" : "hidden";
      if (visible) used.push(rect);
    }
  }
  function size() {
    const aspect = w / h,
      unit = Math.max(spanY, spanX / aspect) / 2;
    camera.top = unit;
    camera.bottom = -unit;
    camera.right = unit * aspect;
    camera.left = -unit * aspect;
    camera.updateProjectionMatrix();
  }
  function move(target: V, dir: V, x: number, y: number) {
    spanY = y;
    spanX = x;
    size();
    camera.zoom = 1;
    camera.updateProjectionMatrix();
    camera.position.copy(at(target, dir.normalize(), 145));
    ctl.target.copy(target);
    ctl.update();
    render();
  }
  function view(v: View) {
    mode = v;
    framing();
    annotations();
    const { centers: c } = result;
    switch (v) {
      case "overview":
        move(new V(21, 8, 20), new V(0.45, 0.32, 1), 65, 61);
        break;
      case "wall":
        move(new V(17, 14, 14), new V(0.15, 0.1, 1), 40, 44);
        break;
      case "below":
        move(new V(25, -5, 22), new V(0.23, -0.88, 1), 64, 37);
        break;
      case "plate":
        move(new V(c.S.x, -1, 14), new V(1, 0.29, 0.56), 21, 18);
        break;
      case "joist":
        move(new V(8, -5, 30), new V(1, -0.34, 0.82), 21, 20);
        break;
      case "full":
        move(new V(23, 30, 22), new V(0.53, 0.29, 1), 70, 105);
        break;
    }
  }
  function emphasize(pick: Part | null, holds: Id[]) {
    pipes.traverse((o) => {
      if (
        !(o instanceof T.Mesh) ||
        !(o.material instanceof T.MeshStandardMaterial)
      )
        return;
      const part = o.userData.part;
      if (!o.userData.base) o.userData.base = o.material.color.clone();
      o.material.color.copy(o.userData.base);
      if (holds.includes(part))
        o.material.color.lerp(new T.Color(0x34c2a6), 0.77);
      else if (part === pick) o.material.color.lerp(new T.Color(0x60c8fa), 0.7);
    });
    render();
  }
  function load(m: Result) {
    result = m;
    dispose(pipes);
    pipes = plumbing(m);
    scene.add(pipes);
    framing();
    annotations();
    if (flow) trace(true);
    render();
  }
  function resize() {
    w = el.clientWidth;
    h = el.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    size();
    render();
  }
  ctl.addEventListener("change", render);
  new ResizeObserver(resize).observe(el);
  resize();
  const ray = new T.Raycaster();
  function hit(e: PointerEvent | MouseEvent) {
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - box.left) / w) * 2 - 1,
        1 - ((e.clientY - box.top) / h) * 2,
      ),
      camera,
    );
    return ray
      .intersectObjects([pipes, wood], true)
      .find((hit) => hit.object instanceof T.Mesh)?.object.userData.part as
      Part | undefined;
  }
  let start = [0, 0];
  canvas.onpointerdown = (e) => {
    start = [e.clientX, e.clientY];
  };
  canvas.onpointermove = (e) => {
    if (!e.buttons) canvas.style.cursor = hit(e) ? "pointer" : "grab";
  };
  canvas.onclick = (e) => {
    if (Math.hypot(e.clientX - start[0], e.clientY - start[1]) < 5) {
      const id = hit(e);
      if (id) onPick(id);
    }
  };
  return {
    view,
    load,
    emphasize,
    trace,
    compare,
    showWood: (v: Layer) => {
      layer = v;
      framing();
      render();
    },
    showTags: (v: boolean) => {
      showLabels = v;
      render();
    },
    zoom: (factor: number) => {
      camera.zoom = T.MathUtils.clamp(camera.zoom * factor, 0.32, 15);
      camera.updateProjectionMatrix();
      render();
    },
  };
}

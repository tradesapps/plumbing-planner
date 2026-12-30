import * as T from "three";
import { Vector3 as V } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { at } from "./model";
export function dispose(group: T.Group) {
  group.traverse((o) => {
    if (o instanceof T.Mesh || o instanceof T.Line) {
      o.geometry.dispose();
      o.material.dispose();
    }
  });
  group.removeFromParent();
}

export function workbench<P extends string>(
  el: HTMLElement,
  onPick: (id: P) => void,
  groups: () => T.Group[],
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
  let w = 0,
    h = 0,
    spanY = 1,
    spanX = 1;

  let showLabels = true;
  type Tag = { p: V; el: HTMLButtonElement; dx: number; dy: number };
  let tags: Tag[] = [];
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
      .intersectObjects(groups(), true)
      .find((hit) => hit.object.visible && hit.object instanceof T.Mesh)?.object
      .userData.part as P | undefined;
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
    scene,
    camera,
    renderer,
    render,
    move,
    add,
    clearTags() {
      labels.replaceChildren();
      tags = [];
    },
    busy: () => pending,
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

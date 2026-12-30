import { bodies, type Fitting } from "./bodies";
import * as T from "three";
import { Vector3 as V } from "three";
import { at, type Analysis as Result, type Id, type Pipe } from "./model";

const up = new V(0, 1, 0);
const white = 0xf5f4ec,
  pvc = 0xecefeb,
  joint = 0x87808b;
const printMaps = new Map<string, T.CanvasTexture>();
function stamp(size: number) {
  const key = String(size);
  if (printMaps.has(key)) return printMaps.get(key)!;
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 48;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#303f51";
  ctx.font = "bold 30px monospace";
  ctx.fillText(
    "PVC   DWV    •    " + size + "″    SCH 40    —    DRAIN   WASTE   VENT",
    4,
    35,
    1016,
  );
  const tex = new T.CanvasTexture(canvas);
  tex.anisotropy = 4;
  tex.colorSpace = T.SRGBColorSpace;
  printMaps.set(key, tex);
  return tex;
}

const plastic = (color: number, roughness = 0.35) =>
  new T.MeshStandardMaterial({ color, roughness });
const basis = (x: V, y: V) =>
  new T.Matrix4().makeBasis(x, y, new V().crossVectors(x, y));
export { fittingLabels, type Fitting } from "./bodies";
export type Part = Id | Fitting;
export function plumbing(m: Result, parts = m.parts) {
  const root = new T.Group();
  function install(
    id: Part,
    g: T.BufferGeometry,
    mat: T.Material,
    pos: V,
    orientation: V | T.Matrix4,
  ) {
    const mesh = new T.Mesh(g, mat);
    mesh.position.copy(pos);
    if (orientation instanceof V)
      mesh.quaternion.setFromUnitVectors(up, orientation);
    else mesh.setRotationFromMatrix(orientation);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.part = id;
    root.add(mesh);
    return mesh;
  }
  function barrel(
    id: Part,
    start: V,
    end: V,
    r: number,
    color: number,
    open = false,
  ) {
    const d = end.clone().sub(start);
    if (d.length() < 1e-9) return;
    const mat = plastic(color);
    if (open) mat.side = T.DoubleSide;
    return install(
      id,
      new T.CylinderGeometry(r, r, d.length(), 64, 1, open),
      mat,
      start.clone().lerp(end, 0.5),
      d.normalize(),
    );
  }
  function sleeve(
    id: Part,
    o: V,
    d: V,
    r: number,
    low: number,
    high: number,
    color: number,
  ) {
    return barrel(id, at(o, d, low), at(o, d, high), r, color);
  }
  function tube(q: Pipe) {
    const { a, z, axis: u, od, id, first, last } = q,
      r = od / 2;
    barrel(id, a, z, r, pvc, true);
    // A hollow end with a flat annular wall. The dark backing sits inside
    // the tube so an orbit does not turn the mouth into a solid cap.
    function mouth(origin: V, out: V) {
      const inner = r - { 1.5: 0.145, 2: 0.154, 3: 0.216 }[q.size];
      const mat = plastic(white);
      const rim = install(
        id,
        new T.RingGeometry(inner, r, 72),
        mat,
        origin,
        up,
      );
      rim.quaternion.setFromUnitVectors(new V(0, 0, 1), out);
      const inside = barrel(
        id,
        origin,
        at(origin, out, -4),
        inner,
        0x676e75,
        true,
      )!;
      inside.material.side = T.BackSide;
      inside.castShadow = false;
      sleeve(id, origin, out, inner, -4, -3.98, 0x1d232d);
    }
    if (!q.entry) mouth(a, u.clone().negate());
    if (!q.exit) mouth(z, u);
    if (q.gap > 11) {
      const len = Math.min(11.25, q.gap - 1.8);
      const forward = new V(0.42, 0.32, 1);
      const tangent = u.clone().cross(forward).normalize();
      const face = new T.MeshBasicMaterial({
        map: stamp(q.size),
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      const geo = new T.CylinderGeometry(
        r + 0.006,
        r + 0.006,
        len,
        10,
        1,
        true,
        -0.2,
        0.4,
      );
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++)
        uv.setXY(i, 1 - uv.getY(i), uv.getX(i));
      const decal = install(
        id,
        geo,
        face,
        first.clone().lerp(last, 0.48),
        basis(tangent, u),
      );
      decal.castShadow = false;
    }
  }
  parts.forEach((q) => {
    const start = root.children.length;
    tube(q);
    if (m.offset && (q === m.offset.before || q === m.offset.middle))
      for (let i = start; i < root.children.length; i++)
        root.children[i].userData.feature =
          q === m.offset.before ? "before" : "middle";
  });
  for (const b of bodies(m)) {
    const start = root.children.length;
    if (b.type === "bend")
      install(
        b.id,
        new T.TorusGeometry(b.R, b.radius, 48, 54, b.angle ?? Math.PI / 2),
        plastic(white),
        b.center,
        basis(b.x, b.y),
      );
    else barrel(b.id, b.a, b.z, b.radius, b.finish === "white" ? white : joint);
    if (b.feature && root.children.length > start)
      root.children[start].userData.feature = b.feature;
  }
  return root;
}

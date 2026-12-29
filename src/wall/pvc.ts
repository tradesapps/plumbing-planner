import * as T from "three";
import { Vector3 as V } from "three";
import { at, type Result, type Id, type Pipe } from "./model";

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
export const fittingLabels = {
  K: "Inlet elbow",
  T: "Reducing tee",
  H: "Wall elbow",
  S: "Long sweep",
  J: "Reducing wye",
};
export type Fitting = keyof typeof fittingLabels;
export type Part = Id | Fitting;
export function plumbing(m: Result) {
  const root = new T.Group(),
    { pipe: p, centers: c } = m;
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
  function socket(id: Fitting, q: Pipe, atStart: boolean) {
    const u = q.axis.clone().multiplyScalar(atStart ? 1 : -1);
    const stop = atStart ? q.a : q.z,
      depth = atStart ? q.entry : q.exit,
      r = q.od / 2;
    sleeve(id, stop, u, r + 0.18, -0.08, depth, white);
    sleeve(id, stop, u, r + 0.205, depth - 0.16, depth - 0.045, white);
    sleeve(id, stop, u, r + 0.19, -0.07, 0.045, white);
    sleeve(id, stop, u, r + 0.013, depth, depth + 0.047, joint);
  }
  function turn(id: Fitting, C: V, i: V, o: V, R: number, r: number) {
    const center = at(at(C, i, -R), o, R);
    install(
      id,
      new T.TorusGeometry(R, r, 48, 54, Math.PI / 2),
      plastic(white),
      center,
      basis(o.clone().negate(), i),
    );
  }
  function bend(id: "K" | "H" | "S", a: Pipe, b: Pipe) {
    turn(id, c[id], a.axis, b.axis, c[id].distanceTo(a.z), a.od / 2 + 0.055);
    socket(id, a, false);
    socket(id, b, true);
  }
  m.parts.forEach(tube);
  bend("K", p.stub, p.arm);
  bend("H", p.wall, p.drop);
  bend("S", p.drop, p.branch);
  barrel("T", p.arm.z, p.wall.a, p.arm.od / 2 + 0.07, white);
  barrel("T", c.T, p.vent.a, p.vent.od / 2 + 0.075, white);
  turn(
    "T",
    c.T,
    p.vent.axis.clone().negate(),
    p.wall.axis,
    1.92,
    p.vent.od / 2 + 0.07,
  );
  socket("T", p.arm, false);
  socket("T", p.wall, true);
  socket("T", p.vent, true);
  barrel("J", p.lead.z, p.tail.a, p.lead.od / 2 + 0.06, white);
  barrel("J", p.branch.z, c.J, p.branch.od / 2 + 0.07, white);
  socket("J", p.branch, false);
  socket("J", p.lead, false);
  socket("J", p.tail, true);
  return root;
}

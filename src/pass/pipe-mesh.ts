import * as T from "three";
import { Vector3 as V } from "three";
const up = new V(0, 1, 0);
const at = (p: V, u: V, d: number) => p.clone().addScaledVector(u, d);
export function pipeMesh(root: () => T.Group) {
  const fitting = 0x29323a,
    band = 0x49545c,
    abs = 0x1b2228,
    pipe = 0x2b4048,
    gold = 0xffb33d,
    mint = 0x37d7b6,
    red = 0xff755e;
  function mesh(
    geometry: T.BufferGeometry,
    color: number,
    id: string,
    lit = true,
  ) {
    const material = lit
      ? new T.MeshStandardMaterial({
          color,
          roughness: 0.38,
          metalness: 0.13,
          side: T.DoubleSide,
        })
      : new T.MeshBasicMaterial({ color, side: T.DoubleSide });
    const part = new T.Mesh(geometry, material);
    part.castShadow = part.receiveShadow = lit;
    part.userData.part = id;
    root().add(part);
    return part;
  }
  function tube(a: V, b: V, r: number, color: number, id: string, lit = true) {
    const m = mesh(
      new T.CylinderGeometry(r, r, a.distanceTo(b), 44, 1, false),
      color,
      id,
      lit,
    );
    m.position.lerpVectors(a, b, 0.5);
    m.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
    return m;
  }
  function hub(p: V, u: V, id: string, large = false, small = false) {
    const r = large ? 2.03 : small ? 1.21 : 1.44;
    const d = large ? 1.5 : small ? 0.687 : 0.75;
    tube(at(p, u, -0.35), at(p, u, d), r, fitting, id);
    for (const z of [-0.35, d - 0.1])
      tube(at(p, u, z), at(p, u, z + 0.1), r + 0.038, band, id);
  }
  function elbow(
    a: V,
    b: V,
    u: V,
    v: V,
    id: string,
    street = false,
    small = false,
  ) {
    const center = a.clone().lerp(b, 0.5);
    const cosine = u.dot(v);
    const bis = v.clone().sub(u).normalize();
    const reach = a.distanceTo(b) / Math.sqrt(2 + 2 * cosine);
    const angle = Math.acos(cosine);
    const radius = reach / Math.tan(angle / 2);
    const pivot = center.addScaledVector(bis, radius * Math.cos(angle / 2));
    const normal = u.clone().cross(v).normalize();
    const start = a.clone().sub(pivot);
    const arc = Array.from({ length: 25 }, (_, i) =>
      start
        .clone()
        .applyAxisAngle(normal, (angle * i) / 24)
        .add(pivot),
    );
    mesh(
      new T.TubeGeometry(
        new T.CatmullRomCurve3(arc),
        48,
        small ? 1.01 : 1.23,
        40,
      ),
      fitting,
      id,
    );
    hub(a, u.clone().negate(), id, false, small);
    if (!street) hub(b, v, id, false, small);
  }
  return { fitting, band, abs, pipe, gold, mint, red, mesh, tube, hub, elbow };
}

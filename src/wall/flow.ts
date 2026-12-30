import * as T from "three";
import { Vector3 as V } from "three";
import type { Analysis as Result } from "./model";

// A schematic, constant-speed tracer. The circular arcs use the same stops
// as the visible elbows. The path through the wye is illustrative.
export function flowPath(m: Result) {
  const p = m.pipe;
  const path = new T.CurvePath<V>();
  const line = (a: V, b: V) => path.add(new T.LineCurve3(a, b));
  function arc(a: V, b: V, corner: V) {
    const center = a.clone().add(b).sub(corner);
    const x = a.clone().sub(center),
      y = b.clone().sub(center);
    const points = Array.from({ length: 21 }, (_, i) =>
      center
        .clone()
        .addScaledVector(x, Math.cos((i * Math.PI) / 40))
        .addScaledVector(y, Math.sin((i * Math.PI) / 40)),
    );
    path.add(new T.CatmullRomCurve3(points));
  }
  line(p.stub.a, p.stub.z);
  arc(p.stub.z, p.arm.a, m.centers.K);
  line(p.arm.a, p.wall.z);
  arc(p.wall.z, p.drop.a, m.centers.H);
  line(p.drop.a, p.drop.z);
  arc(p.drop.z, p.branch.a, m.centers.S);
  line(p.branch.a, p.branch.z);
  path.add(new T.QuadraticBezierCurve3(p.branch.z, m.centers.J, p.tail.a));
  line(p.tail.a, p.tail.z);
  return path;
}
export function tracer(m: Result) {
  const path = flowPath(m);
  const group = new T.Group();
  const trail = new T.Mesh(
    new T.TubeGeometry(path, 260, 0.085, 10, false),
    new T.MeshBasicMaterial({
      color: 0x009593,
      transparent: true,
      opacity: 0.84,
      depthTest: false,
      depthWrite: false,
    }),
  );
  trail.renderOrder = 9;
  group.add(trail);
  const dots = Array.from({ length: 7 }, () => {
    const point = new T.Mesh(
      new T.SphereGeometry(0.235, 20, 12),
      new T.MeshBasicMaterial({
        color: 0x013f49,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }),
    );
    point.renderOrder = 10;
    group.add(point);
    return point;
  });
  return {
    group,
    step(time: number) {
      dots.forEach((p, i) =>
        p.position.copy(path.getPoint((time / 7500 + i / dots.length) % 1)),
      );
    },
  };
}

// Only the drain center path is compared. The original is a visual guide
// and cannot participate in ray picking, locks or clearance checks.
export function originalGuide(base: Result) {
  const line = new T.Line(
    new T.BufferGeometry().setFromPoints(flowPath(base).getPoints(28)),
    new T.LineDashedMaterial({
      color: 0xffb54a,
      dashSize: 0.62,
      gapSize: 0.4,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  );
  line.computeLineDistances();
  line.renderOrder = 12;
  const group = new T.Group();
  const corridor = new T.Mesh(
    new T.TubeGeometry(flowPath(base), 180, 0.16, 12, false),
    new T.MeshBasicMaterial({
      color: 0xffab3c,
      opacity: 0.42,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  );
  corridor.renderOrder = 11;
  group.add(line, corridor);
  return group;
}

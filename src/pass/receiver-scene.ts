import * as T from "three";
import { Vector3 as V } from "three";
import { workbench, dispose } from "../wall/workbench";
import { timber } from "../wall/wood";
import { PIPE_OD } from "../data/fittings";
import type { Receiver } from "./receiver";
import type { field } from "./field";

export type Angle = "orbit" | "plan" | "bore";
export function survey(host: HTMLElement, pick: (n: number) => void) {
  let fixed = new T.Group(),
    marker = new T.Group();
  const stage = workbench<string>(
    host,
    (id) => pick(+id),
    () => [fixed],
  );
  stage.renderer.domElement.setAttribute(
    "aria-label",
    "Inspect the openings and the graded main. Gold dashes show the distance comparison only.",
  );
  const X = new V(1, 0, 0),
    Z = new V(0, 0, 1),
    up = new V(0, 1, 0);
  let current: Receiver | undefined;
  let priorWood = true;
  let priorBore = -1;
  function cylinder(
    container: T.Group,
    start: V,
    end: V,
    r: number,
    color: number,
    lit = false,
  ) {
    const axis = end.clone().sub(start);
    const mesh = new T.Mesh(
      new T.CylinderGeometry(r, r, axis.length(), 56, 1, false),
      lit
        ? new T.MeshStandardMaterial({ color, roughness: 0.38 })
        : new T.MeshBasicMaterial({ color }),
    );
    mesh.quaternion.setFromUnitVectors(up, axis.normalize());
    mesh.position.lerpVectors(start, end, 0.5);
    container.add(mesh);
  }
  function draw(
    r: Receiver,
    calc: ReturnType<typeof field>,
    n: number,
    v: Angle,
    wood: boolean,
    tags: boolean,
    frame: boolean,
  ) {
    const { section: p, main: m, boresZ, extent } = r;
    const hole = p.gates[n],
      bore = v === "bore" ? n : -1;
    const pos = (t: number) =>
      new V(m.x, -m.depth - (p.grade * t) / 12, m.z + m.sign * t);
    const mid = (i: number) => new V(p.gates[i].x, -p.gates[i].depth, boresZ);
    if (current !== r || wood !== priorWood || priorBore !== bore) {
      current = r;
      priorWood = wood;
      priorBore = bore;
      dispose(fixed);
      fixed = new T.Group();
      stage.scene.add(fixed);
      for (const [i, h] of p.gates.entries()) {
        if (bore !== -1 && i !== bore) continue;
        const center = mid(i);
        const id = String(i),
          half = p.width / 2;
        if (wood) {
          const plank = timber(
            {
              id,
              label: "Joist",
              kind: "joist",
              box: {
                min: { x: h.x - half, y: -p.joistDepth, z: 0 },
                max: { x: h.x + half, y: 0, z: extent },
              },
              depthIn: p.joistDepth,
              thicknessIn: p.width,
              engineered: false,
              bearing: false,
            },
            {
              id: "hole" + id,
              memberId: id,
              memberKind: "joist",
              memberIndex: h.index,
              center,
              axis: "x",
              diameterIn: h.diameter,
              status: "existing",
            },
            false,
          );
          plank.userData.part = id;
          fixed.add(plank);
        }
        for (const side of [-1, 1]) {
          const rim = new T.Mesh(
            new T.RingGeometry(h.diameter / 2, h.diameter / 2 + 0.15, 64),
            new T.MeshBasicMaterial({ color: 0x5cdac5, side: T.DoubleSide }),
          );
          rim.position.copy(center).addScaledVector(X, side * (half + 0.01));
          rim.quaternion.setFromUnitVectors(Z, X);
          rim.userData.part = id;
          fixed.add(rim);
        }
      }
      if (bore === -1) {
        const radius = PIPE_OD[3] / 2;
        cylinder(fixed, pos(0), pos(m.length), radius, 0x222d34, true);
        for (let t = 0; t < m.length; t += 12)
          cylinder(
            fixed,
            pos(t),
            pos(Math.min(t + 0.24, m.length)),
            radius + 0.016,
            0x8fabb0,
          );
        cylinder(
          fixed,
          pos(Math.max(0, m.length - 0.38)),
          pos(m.length),
          radius + 0.03,
          0x56e0c8,
        );
      }
      stage.renderer.shadowMap.needsUpdate = true;
    }
    dispose(marker);
    marker = new T.Group();
    stage.scene.add(marker);
    stage.clearTags();
    const start = mid(n),
      end = pos(calc.at.distance),
      sign = Math.sign(m.x - hole.x);
    if (v === "bore") {
      const g = p.grade / 12;
      const cut = (dx: number) =>
        start.clone().add(new V(sign * dx, -dx * g, 0));
      const shape = new T.Shape();
      shape.absarc(0, 0, PIPE_OD[2] / 2, 0, Math.PI * 2, false);
      const voidPath = new T.Path();
      voidPath.absarc(0, 0, PIPE_OD[2] / 2 - 0.154, 0, Math.PI * 2, true);
      shape.holes.push(voidPath);
      const body = new T.Mesh(
        new T.ExtrudeGeometry(shape, {
          depth: cut(-2).distanceTo(cut(1.1)),
          curveSegments: 60,
          bevelEnabled: false,
        }),
        new T.MeshStandardMaterial({ color: 0x262f35 }),
      );
      body.position.copy(cut(-2));
      body.quaternion.setFromUnitVectors(Z, cut(1.1).sub(cut(-2)).normalize());
      marker.add(body);
      stage.add(cut(1.1), "2″ branch", 58, -65, () => pick(n));
    } else {
      const line = new T.Line(
        new T.BufferGeometry().setFromPoints([start, end]),
        new T.LineDashedMaterial({
          color: 0xffc154,
          dashSize: 1.7,
          gapSize: 1,
          depthTest: false,
          depthWrite: false,
        }),
      );
      line.computeLineDistances();
      line.renderOrder = 5;
      marker.add(line);
      const a = calc.at.distance;
      cylinder(
        marker,
        pos(Math.max(0, a - 1)),
        pos(Math.min(m.length, a + 1)),
        PIPE_OD[3] / 2 + 0.07,
        0xffbf54,
      );
      for (const pt of [start, end]) {
        const dot = new T.Mesh(
          new T.SphereGeometry(0.95),
          new T.MeshBasicMaterial({
            color: 0xffbf54,
            depthTest: false,
            depthWrite: false,
          }),
        );
        dot.position.copy(pt);
        dot.renderOrder = 6;
        marker.add(dot);
      }
      const side = m.z + m.sign * m.length > boresZ ? sign : -sign;
      stage.add(
        start,
        "J" + hole.index + " · opening",
        side * 22,
        -65,
        () => pick(n),
        "warn",
      );
      stage.add(
        end,
        "Main · " + +a.toFixed(1) + "″",
        side * 25,
        58,
        () => pick(n),
        "warn",
      );
      stage.add(
        pos(a > m.length / 2 ? 0 : m.length),
        "3″ main",
        side * 19,
        48,
        () => pick(n),
        "pass",
      );
    }
    if (frame) {
      const lo = Math.min(0, m.z, m.z + m.sign * m.length),
        hi = Math.max(extent, m.z, m.z + m.sign * m.length);
      const w = Math.abs(p.gates[0].x - m.x) + 12;
      const center = new V(
        (m.x + p.gates[0].x) / 2,
        -p.joistDepth / 2,
        (lo + hi) / 2,
      );
      if (v === "bore") stage.move(start, new V(sign, 0.03, -0.095), 8, 6.6);
      else if (v === "plan")
        stage.move(center, new V(0.005 * sign, 1, 0), hi - lo + 26, w + 36);
      else
        stage.move(
          center,
          new V(sign, 0.86, -0.71),
          hi - lo + 26,
          0.44 * (hi - lo) + 0.84 * w + 32,
        );
    }
    stage.showTags(tags);
  }
  return { draw, zoom: stage.zoom };
}

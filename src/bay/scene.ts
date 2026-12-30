import * as T from "three";
import { Vector3 as V } from "three";
import { workbench, dispose } from "../wall/workbench";
import { timber } from "../wall/wood";
import { doors, height, opening, OD, type Job, type Point } from "./model";
import type { Plan } from "./search";

export type Camera = "orbit" | "top" | "bore";
export function scene(el: HTMLElement, pick: (part: string) => void) {
  let parts = new T.Group();
  const bench = workbench(el, pick, () => [parts]);
  bench.renderer.domElement.setAttribute(
    "aria-label",
    "Orbit the joists and select a cut or opening.",
  );
  function mesh(
    geometry: T.BufferGeometry,
    color: number,
    part: string,
    shine = 0.36,
  ) {
    const m = new T.Mesh(
      geometry,
      new T.MeshStandardMaterial({
        color,
        roughness: shine,
        metalness: 0.1,
        side: T.DoubleSide,
      }),
    );
    m.castShadow = m.receiveShadow = true;
    m.userData.part = part;
    parts.add(m);
    return m;
  }
  const Y = new V(0, 1, 0),
    Z = new V(0, 0, 1),
    X = new V(1, 0, 0);
  function tube(a: V, b: V, r: number, color: number, id: string) {
    if (a.distanceTo(b) < 0.00001) return;
    const o = mesh(
      new T.CylinderGeometry(r, r, a.distanceTo(b), 64, 1, true),
      color,
      id,
    );
    o.position.lerpVectors(a, b, 0.5);
    o.quaternion.setFromUnitVectors(Y, b.clone().sub(a).normalize());
  }
  function ring(
    p: V,
    axis: V,
    r: number,
    inner: number,
    color: number,
    id: string,
  ) {
    const disc = mesh(new T.RingGeometry(inner, r, 96), color, id);
    disc.position.copy(p);
    disc.quaternion.setFromUnitVectors(Z, axis);
  }
  function redraw(
    job: Job,
    plan: Plan | undefined,
    select: string,
    showWood: boolean,
    labels: boolean,
  ) {
    dispose(parts);
    parts = new T.Group();
    bench.scene.add(parts);
    bench.clearTags();
    const pos = (a: Point) => new V(a.x, height(a.x, job.grade), a.z);
    const axial = pos(job.end)
      .setZ(0)
      .sub(pos({ x: 0, z: 0 }))
      .normalize();
    const stations = doors(job),
      zs = stations.map((a) => a.z);
    const end = pos(job.end),
      start = pos(stations[0]);
    const green = 0x28d1ae;
    for (const [i, h] of job.holes.entries()) {
      const center = pos(h);
      const id = "b" + i;
      const depth = job.holes.length === 3 ? 11.25 : 9.25;
      const color =
        plan &&
        "floor" in plan &&
        (plan as Plan & { exception?: boolean }).exception
          ? "allowance"
          : opening(job, h).kind;
      if (showWood) {
        const board = timber(
          {
            id: "B" + i,
            label: "Joist",
            kind: "joist",
            box: {
              min: { x: h.x - 0.75, y: -depth, z: Math.min(...zs) - 8 },
              max: { x: h.x + 0.75, y: 0, z: Math.max(...zs) + 8 },
            },
            depthIn: depth,
            thicknessIn: 1.5,
            engineered: false,
            bearing: false,
          },
          {
            id,
            memberId: "B" + i,
            memberKind: "joist",
            memberIndex: i,
            center,
            axis: "x",
            diameterIn: h.diameter,
            status: "existing",
          },
          false,
        );
        board.userData.part = id;
        parts.add(board);
      }
      for (const sign of [-1, 1])
        ring(
          center.clone().addScaledVector(X, sign * 0.751),
          X,
          h.diameter / 2 + (select === id ? 0.15 : 0.08),
          h.diameter / 2,
          color === "wood"
            ? 0xff422a
            : color === "allowance"
              ? 0xffae21
              : green,
          id,
        );
      bench.add(
        center,
        `J${i + 1} · Ø${h.diameter}″`,
        28,
        65,
        () => pick(id),
        color === "clear" ? "pass" : color === "wood" ? "bad" : "warn",
      );
    }
    const dark = 0x27333a;
    for (const [i, p] of [start, end].entries()) {
      const id = "p" + (i ? (plan?.turns.length ?? 0) : 0);
      const sign = i ? 1 : -1;
      const outward = p.clone().addScaledVector(axial, sign * 1.7);
      tube(outward, p, OD / 2, 0x62818c, id);
      tube(outward, p, 1, 0x0a161a, id);
      ring(outward, axial, OD / 2, 1, 0x9ab1b7, id);
      tube(
        p.clone().addScaledVector(axial, sign * 0.16),
        p,
        OD / 2 + 0.025,
        green,
        id,
      );
      bench.add(
        p,
        i ? "B · Fixed" : "A · Fixed",
        i ? -14 : 14,
        -67,
        () => pick(id),
        "pass",
      );
    }
    if (plan) {
      const runs = plan.trace.runs;
      runs.forEach((r, i) => {
        const p = pos(r.start),
          q = pos(r.end),
          id = "p" + i;
        const color = select === id ? 0x0da591 : dark;
        tube(p, q, OD / 2, color, id);
        if (select === id)
          bench.add(
            p.clone().lerp(q, 0.33),
            `P${i + 1} · ${r.cut.toFixed(3)}″`,
            20,
            -62,
            () => pick(id),
            "pass",
          );
        if (i === runs.length - 1) return;
        const corner = pos(r.to),
          other = pos(runs[i + 1].start);
        const socket = "e" + i,
          body = select === socket ? 0x0fa892 : 0x1c262e;
        const a = corner.clone().sub(q).normalize(),
          b = corner.clone().sub(other).normalize();
        // The nominal seat geometry is rigid. The cosmetic shells between the lips are illustrative.
        const inside = q.clone().addScaledVector(a, 0.75),
          outside = other.clone().addScaledVector(b, 0.75);
        mesh(
          new T.TubeGeometry(
            new T.QuadraticBezierCurve3(inside, corner, outside),
            32,
            1.28,
            48,
            false,
          ),
          body,
          socket,
          0.29,
        );
        for (const [lip, axis] of [
          [q, a],
          [other, b],
        ]) {
          const at = (d: number) => lip.clone().addScaledVector(axis, d);
          tube(lip, at(0.76), 1.415, body, socket);
          ring(lip, axis, 1.415, OD / 2, body, socket);
          ring(at(0.76), axis, 1.415, 1.265, body, socket);
          tube(
            at(0.055),
            at(0.148),
            1.438,
            select === socket ? green : 0x39444b,
            socket,
          );
        }
      });
    }
    bench.renderer.shadowMap.needsUpdate = true;
    bench.showTags(labels);
  }
  function frame(job: Job, view: Camera, hole: number) {
    const zs = doors(job).map((p) => p.z);
    const center = new V(
      job.end.x / 2,
      -4,
      (Math.max(...zs) + Math.min(...zs)) / 2,
    );
    if (view === "bore") {
      const b = job.holes[hole] ?? job.holes[0];
      if (b)
        return bench.move(
          new V(b.x, height(b.x, job.grade), b.z),
          new V(0.94, 0.36, 0.32),
          13,
          11,
        );
    }
    const dir = view === "top" ? new V(0, 1, 0.00001) : new V(0.38, 0.96, 1.25);
    bench.move(
      center,
      dir,
      job.end.x + 11,
      Math.max(...zs) - Math.min(...zs) + 19,
    );
  }
  return { redraw, frame, zoom: bench.zoom };
}

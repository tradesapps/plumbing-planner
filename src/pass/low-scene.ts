import * as T from "three";
import { Vector3 as V } from "three";
import { pipeMesh } from "./pipe-mesh";
import { parts, type Low } from "./low";
import type { Lens } from "./end-scene";
import type { workbench } from "../wall/workbench";
type Stage = ReturnType<typeof workbench<Lens>>;
const at = (p: V, u: V, d: number) => p.clone().addScaledVector(u, d);
export function drawLow(
  stage: Stage,
  route: T.Group,
  focus: (l: Lens) => void,
  h: Low,
  lens: Lens,
  wood: boolean,
) {
  const { hub, mesh, tube, fitting, band, red, gold } = pipeMesh(
    () => route,
  );
  const {
    before,
    after,
    tap,
    root,
    far,
    side,
    turn,
    start,
    back,
    elbow,
    stop,
    rise,
    face,
    up,
    tip,
    low,
  } = h;
  const { bay, wall, z, hole } = low;
  const { deck, q } = h.a.base.trial;
  const blue = 0x61b9ec;
  const short = h.hub < 0;
  const opening = new V(turn.x, deck, z);
  const tag = (p: V, t: string, l: Lens, x: number, y: number, tone = "") =>
    stage.add(p, t, x, y, () => focus(l), tone);
  function small(p: V, u: V, l: Lens, color = fitting) {
    tube(at(p, u, -0.26), at(p, u, parts.lip), 1.24, color, l);
    tube(
      at(p, u, parts.lip - 0.08),
      at(p, u, parts.lip),
      1.25,
      color === fitting ? band : color,
      l,
    );
  }
  function bend(a: V, b: V, u: V, v: V, l: Lens) {
    const half = Math.acos(u.dot(v)) / 2;
    const R = a.distanceTo(b) / (2 * Math.sin(half));
    const axis = u.clone().cross(v).normalize();
    const center = at(a, axis.clone().cross(u), R);
    const knots = Array.from({ length: 17 }, (_, i) =>
      a
        .clone()
        .sub(center)
        .applyAxisAngle(axis, (2 * half * i) / 16)
        .add(center),
    );
    mesh(
      new T.TubeGeometry(new T.CatmullRomCurve3(knots), 32, 1.04, 32),
      fitting,
      l,
    );
  }
  tube(before, after, 1.25, fitting, "rise");
  hub(before, back, "rise");
  hub(after, q.u, "rise");
  tube(tap, root, 1.06, fitting, "rise");
  small(root, side, "rise");
  tube(root, far, 0.95, blue, "rise");
  small(far, side.clone().negate(), "rise");
  bend(far, start, side, back, "rise");
  small(start, back, "rise");
  tube(start, stop, 0.95, blue, "wall");
  small(stop, q.u, "wall");
  bend(stop, rise, back, up, "bore");
  small(rise, up, "bore", short ? red : fitting);
  tube(rise, tip, 0.95, blue, "wall");
  tube(at(tip, up, 0.002), at(tip, up, 0.015), 0.8, 0x233948, "wall");
  if (wood) {
    const w = wall.face;
    // Show a slice through the proposed bore, not a solid block over the pipe.
    const plate = (
      y: number,
      thick: number,
      front: number,
      depth: number,
      tint: number,
    ) => {
      const a = new T.Shape();
      a.moveTo(-9, -(front + depth - z));
      a.lineTo(9, -(front + depth - z));
      a.lineTo(9, z - front);
      a.lineTo(-9, z - front);
      a.closePath();
      const p = new T.Path();
      p.absarc(0, 0, hole / 2, 0, 2 * Math.PI, false);
      a.holes.push(p);
      const slab = mesh(
        new T.ExtrudeGeometry(a, {
          depth: thick,
          bevelEnabled: false,
          curveSegments: 40,
        }),
        tint,
        "bore",
      );
      slab.rotation.x = -Math.PI / 2;
      slab.position.set(turn.x, y, z);
      slab.material.transparent = true;
      slab.material.opacity = lens === "bore" ? 0.43 : 0.8;
      slab.material.depthWrite = false;
    };
    plate(0, deck, 0, w + 4, 0xb58961);
    plate(deck, bay.plate, 0, w, 0xe4b987);
    for (const x of bay.studs)
      if (Math.abs(x - turn.x) < 8) {
        const stud = mesh(
          new T.BoxGeometry(bay.studWidth, 13, w),
          0xd5a771,
          "bore",
        );
        stud.position.set(x, deck + bay.plate + 6.5, w / 2);
      }
    if (
      lens !== "wall" &&
      lens !== "bore" &&
      lens !== "rise" &&
      lens !== "trap"
    ) {
      const member = mesh(
        new T.BoxGeometry(
          h.a.r.section.width,
          h.a.r.section.joistDepth,
          h.a.r.extent,
        ),
        0xb08056,
        "route",
      );
      member.position.set(
        bay.far,
        -h.a.r.section.joistDepth / 2,
        h.a.r.extent / 2,
      );
    }
  }
  if (lens === "bore") {
    const rim = at(face, new V(0, up.z, -up.y), 1.25);
    tube(
      new V(rim.x - 2, 0, rim.z),
      new V(rim.x + 2, 0, rim.z),
      0.018,
      gold,
      "bore",
      false,
    );
    tag(
      rim,
      Math.abs(h.hub).toFixed(4) + (short ? "″ over" : "″ clear"),
      "wall",
      33,
      56,
      short ? "warn" : "pass",
    );
    tag(opening, "Plate + deck", "wall", -36, -45);
  } else if (lens === "rise") {
    tag(tap, "601 · takeoff", "wall", -25, -41);
    tag(turn, "321 · 45°", "bore", 29, 42);
  } else if (lens === "wall" || lens === "route") {
    tag(elbow, "300 · wall turn", "bore", 26, 46, short ? "warn" : "pass");
    tag(turn, "Return", "rise", -28, -43);
  }
}
export function aimLow(stage: Stage, h: Low, lens: Lens) {
  const side = Math.sign(h.low.bay.far - h.low.bay.near);
  if (lens === "bore") stage.move(h.face, new V(side, -0.22, 0.5), 12, 11);
  else if (lens === "rise")
    stage.move(
      h.tap.clone().lerp(h.turn, 0.45),
      new V(side * 0.44, 1, 0.12),
      19,
      17,
    );
  else if (lens === "wall") {
    const p = h.elbow.clone().lerp(h.tap, 0.5);
    stage.move(p, new V(side, 0.85, -0.22), h.tap.z - h.elbow.z + 20, 39);
  }
}

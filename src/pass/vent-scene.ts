import * as T from "three";
import { Vector3 as V } from "three";
import { pipeMesh } from "./pipe-mesh";
import type { Lens } from "./end-scene";
import type { workbench } from "../wall/workbench";
import type { LocalVent, HeldVent } from "./vent";
export type VentView = {
  trial: LocalVent;
  held?: HeldVent;
  mode: "wall" | "low" | "local";
};
const at = (p: V, u: V, d: number) => p.clone().addScaledVector(u, d);
export function drawVent(
  stage: ReturnType<typeof workbench<Lens>>,
  route: T.Group,
  focus: (v: Lens) => void,
  view: VentView,
  lens: Lens,
) {
  const { mesh, tube, hub, red, mint, gold, fitting } = pipeMesh(() => route);
  const { trial: h, mode, held } = view;
  const { tap, center, up, before, after, root, face, point, end, a } = h;
  const { stackX, stackZ } = tap.wall;
  const wallZ = tap.wall.face;
  const { q, deck } = a.base.trial;
  const color = 0x72c6ff;
  const low = mode === "low",
    local = mode === "local";
  const err = h.result !== "local" && h.result !== "allowance";
  const hit = err ? red : h.result === "allowance" ? gold : color;
  const aim = (
    p: V,
    label: string,
    l: Lens,
    dx: number,
    dy: number,
    tone = "",
  ) => stage.add(p, label, dx, dy, () => focus(l), tone);
  const left = Math.min(stackX, center.x) - 9,
    right = Math.max(stackX, center.x) + 9;
  const shade = (
    shape: T.BufferGeometry,
    pos: V,
    tint: number,
    alpha: number,
  ) => {
    const m = mesh(shape, tint, "wall", false);
    m.position.copy(pos);
    m.material.transparent = true;
    m.material.opacity = alpha;
    m.material.depthWrite = false;
  };
  shade(
    new T.BoxGeometry(right - left, 18, wallZ),
    new V((right + left) / 2, deck + 9, wallZ / 2),
    0xe3c497,
    0.21,
  );
  const line = (a: V, b: V, tint: number, step = 0.8) => {
    const l = new T.Line(
      new T.BufferGeometry().setFromPoints([a, b]),
      new T.LineDashedMaterial({
        color: tint,
        dashSize: step,
        gapSize: step * 0.65,
      }),
    );
    l.computeLineDistances();
    route.add(l);
  };
  for (const height of [deck, deck + 18])
    line(new V(left, height, wallZ), new V(right, height, wallZ), gold, 1.5);
  const target = new V(stackX, 18 + deck, stackZ);
  tube(new V(stackX, -4, stackZ), target, 1.1875, 0x415965, "wall");
  const edge = new V(center.x, deck, wallZ);
  if (lens === "wall" || lens === "plan")
    aim(edge, "Wall zone", "route", 28, -48);
  if (local) {
    const form = h.aperture.bore;
    const centerHole = new V().copy(form.center);
    const block = new T.Shape();
    block.moveTo(-5, -6);
    block.lineTo(5, -6);
    block.lineTo(5, 6);
    block.lineTo(-5, 6);
    block.closePath();
    const hole = new T.Path();
    hole.absarc(0, 0, form.diameterIn / 2, 0, 2 * Math.PI, false);
    block.holes.push(hole);
    const slab = mesh(
      new T.ExtrudeGeometry(block, {
        depth: deck,
        bevelEnabled: false,
        curveSegments: 36,
      }),
      0xddb984,
      "bore",
    );
    slab.position.set(centerHole.x, 0, centerHole.z);
    slab.rotation.x = -Math.PI / 2;
    slab.material.transparent = true;
    slab.material.opacity = 0.64;
    slab.material.depthWrite = false;
    const r = form.diameterIn / 2;
    for (const y of [deck + 0.012, -0.012]) {
      const ring = mesh(
        new T.RingGeometry(r, r + 0.1, 64),
        held ? gold : mint,
        "bore",
        false,
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(centerHole.x, y, centerHole.z);
    }
    tube(before, after, 1.255, fitting, "rise");
    hub(before, q.u.clone().negate(), "rise");
    hub(after, q.u, "rise");
    tube(center, root, 1.045, fitting, "rise");
    tube(at(root, up, -0.28), face, 1.25, fitting, "rise");
    tube(at(face, up, -0.1), face, 1.257, 0x657581, "rise");
    if (held?.pipe) {
      tube(held.pipe.from, held.pipe.to, 0.95, gold, "rise");
      if (h.result === "pin") line(root, end, red, 0.25);
    } else tube(root, end, 0.95, hit, "rise");
    // Mark the open top of this stub, not a sealed cap.
    tube(
      at(held?.pipe?.to ?? end, up, 0.002),
      at(held?.pipe?.to ?? end, up, 0.012),
      0.806,
      0x1b2d33,
      "rise",
    );
    if (lens === "bore")
      aim(centerHole, held ? "Held hole" : "New hole", "rise", 25, -45, "warn");
    else {
      aim(center, "401 · trial", "bore", 24, 48);
      aim(
        held?.pipe?.to ?? end,
        held?.pipe ? "Held vent" : "Open vent",
        "rise",
        -26,
        -32,
        held ? "warn" : "pass",
      );
    }
    if (lens === "wall") line(edge, point, red, 1.8);
  } else {
    const travel = center.z - wallZ;
    const top = low
      ? new V(center.x, center.y + (travel * a.r.section.grade) / 12, wallZ)
      : new V(center.x, deck, center.z - (deck - center.y));
    const tip = low ? new V(center.x, top.y + 3 * q.c, top.z) : edge;
    line(center, top, color, 0.8);
    line(top, tip, red, 0.75);
    for (const p of [center, top, tip]) {
      const marker = mesh(
        new T.SphereGeometry(0.65, 24, 16),
        p === tip ? red : color,
        "wall",
        false,
      );
      marker.position.copy(p);
    }
    if (lens === "wall" || lens === "plan") {
      aim(center, "Tap", "rise", -25, 48);
      aim(top, low ? "Turn limit" : "Floor reached", "wall", -30, -46, "warn");
    }
  }
}
export function aimVent(
  stage: ReturnType<typeof workbench<Lens>>,
  view: VentView,
  lens: Lens,
  side: number,
) {
  const { trial: v } = view;
  const { center, point, tap } = v;
  if (lens === "bore") stage.move(point, new V(side, 0.8, 0.32), 10, 10);
  else if (lens === "rise")
    stage.move(
      center.clone().lerp(v.end, 0.4),
      new V(side, 0.28, 0.38),
      31,
      30,
    );
  else if (lens === "wall") {
    const span = center.z - tap.wall.face;
    stage.move(
      new V(center.x, 3, center.z - span * 0.5),
      new V(side, 0.23, 0.065),
      span + 22,
      51,
    );
  }
}

import { drawLow, aimLow } from "./low-scene";
import type { Low } from "./low";
import { drawVent, aimVent, type VentView } from "./vent-scene";
import type { Plumb } from "./plumb";
import * as T from "three";
import { Vector3 as V } from "three";
import { dispose, workbench } from "../wall/workbench";
import { timber } from "../wall/wood";
import { pipeMesh } from "./pipe-mesh";
import type { EndStudy } from "./bypass";
export type Lens =
  "route" | "plan" | "end" | "trap" | "joint" | "wall" | "rise" | "bore";
const at = (p: V, u: V, d: number) => p.clone().addScaledVector(u, d);
export function endScene(host: HTMLElement, focus: (key: Lens) => void) {
  let frame = new T.Group(),
    route = new T.Group(),
    prior = "";
  const stage = workbench<Lens>(host, focus, () => [route, frame]);
  stage.renderer.domElement.setAttribute(
    "aria-label",
    "Orbit the floor and select the trap, bypass or wye.",
  );
  const { fitting, abs, gold, mint, red, mesh, hub, tube, elbow } = pipeMesh(
    () => route,
  );
  const grid = stage.scene.children.find((a) => a instanceof T.GridHelper);
  const draw = (
    study: EndStudy,
    lens: Lens,
    wood: boolean,
    tags: boolean,
    move: boolean,
    inlet?: Plumb,
    vent?: VentView,
    low?: Low,
  ) => {
    const { site: r, trial: a, state } = study;
    const { section: p, main: m } = r;
    const { q, inletStop, k, shoulder } = a;
    const shower = inlet?.shower ?? a.shower;
    const holeDiameter = inlet?.settings.hole ?? a.aperture.bore.diameterIn;
    const { v, u, b, join, turn, edge, pipes } = q;
    const { feed, diagonal, upstream, downstream } = pipes;
    const sign = m.sign,
      hand = Math.sign(m.x - shower.x);
    const width = Math.abs(m.x - shower.x);
    const half = p.width / 2;
    const key = JSON.stringify([r, wood]);
    if (prior !== key) {
      prior = key;
      dispose(frame);
      frame = new T.Group();
      stage.scene.add(frame);
      if (wood)
        for (const h of p.gates) {
          const id = "j" + h.index;
          const plank = timber(
            {
              id,
              kind: "joist",
              label: "Joist",
              box: {
                min: { x: h.x - half, y: -p.joistDepth, z: 0 },
                max: { x: h.x + half, y: 0, z: r.extent },
              },
              depthIn: p.joistDepth,
              thicknessIn: p.width,
              engineered: false,
              bearing: false,
            },
            {
              id: "hole" + id,
              memberKind: "joist",
              memberIndex: h.index,
              memberId: id,
              center: new V(h.x, -h.depth, r.boresZ),
              axis: "x",
              diameterIn: h.diameter,
              status: "existing",
            },
            false,
          );
          plank.userData.part = "end";
          frame.add(plank);
        }
    }
    dispose(route);
    route = new T.Group();
    stage.scene.add(route);
    stage.clearTags();
    const middle = (m.x + shower.x) / 2,
      tip = m.z + m.sign * m.length;
    const hi = Math.max(tip, m.z, r.extent),
      lo = Math.min(0, tip, m.z);
    const run = hi - lo,
      mid = new V(middle, -4, (hi + lo) / 2);
    if (grid) {
      grid.position.set(middle, -p.joistDepth - 5, mid.z);
      grid.scale.setScalar(1.7);
    }
    const clear = state !== "geometry" && state !== "short";
    const line = (a: V, b: V, color: number) => {
      const l = new T.Line(
        new T.BufferGeometry().setFromPoints([a, b]),
        new T.LineDashedMaterial({ color, dashSize: 1.6, gapSize: 0.95 }),
      );
      l.computeLineDistances();
      route.add(l);
    };
    const e = new V(shoulder.x, -study.header.depth, edge - sign * 0.75);
    const startX = shower.x - hand * 6,
      endX = m.x + hand * 6;
    const y = -p.joistDepth - 2;
    const pos = (x: number, z: number) => new V(x, y, z);
    line(pos(startX, edge), pos(endX, edge), gold);
    if (q.mainPast > 0) {
      const panel = mesh(
        new T.PlaneGeometry(width + 12, q.mainPast),
        gold,
        "end",
        false,
      );
      panel.position.set(middle, y, (edge + tip) / 2);
      panel.rotation.x = -Math.PI / 2;
      panel.material.transparent = true;
      panel.material.opacity = 0.065;
      panel.material.depthWrite = false;
      for (const x of [startX, endX]) line(pos(x, edge), pos(x, tip), gold);
      line(pos(startX, tip), pos(endX, tip), gold);
    }
    if (study.obstacle === "header") {
      const topX = p.gates[0].x - hand * half;
      const h = mesh(
        new T.BoxGeometry(Math.abs(topX - startX), p.joistDepth, 1.5),
        red,
        "end",
      );
      h.position.set((topX + startX) / 2, -p.joistDepth / 2, e.z);
      h.material.transparent = true;
      h.material.opacity = 0.74;
      h.material.depthWrite = false;
    }
    if (clear) {
      tube(upstream.a, upstream.b, 1.75, abs, "joint");
      tube(downstream.a, downstream.b, 1.75, abs, "joint");
      tube(upstream.b, downstream.a, 1.81, fitting, "joint");
      tube(join, diagonal.b, 1.25, fitting, "joint");
      hub(upstream.b, v.clone().negate(), "joint", true);
      hub(downstream.a, v, "joint", true);
      hub(diagonal.b, b.clone().negate(), "joint");
      if (vent) drawVent(stage, route, focus, vent, lens);
      if (low) {
        drawLow(stage, route, focus, low, lens, wood);
        tube(feed.a, low.before, 1.1875, 0x289b92, "rise");
        tube(low.after, feed.b, 1.1875, 0x289b92, "end");
      } else if (vent?.mode === "local") {
        tube(feed.a, vent.trial.before, 1.1875, 0x289b92, "rise");
        tube(vent.trial.after, feed.b, 1.1875, 0x289b92, "end");
      } else
        tube(feed.a, feed.b, 1.1875, state === "hit" ? red : 0x289b92, "end");
      tube(
        diagonal.a,
        diagonal.b,
        1.1875,
        state === "grade" ? red : mint,
        "joint",
      );
      elbow(feed.b, diagonal.a, u, b, "end");
      const arm = shoulder.distanceTo(a.corner);
      const curve = new T.CatmullRomCurve3(
        [
          [0, 0],
          [0.5, 1.5],
          [2.25, study.body.B - 2.5],
          [4, 1.5],
          [4.5, 0],
          [4.65, -1.4],
          [5.5, -2.25],
          [arm, -2.5],
        ].map(([x, d]) => at(at(inletStop, k, d), u, x)),
      );
      mesh(
        new T.TubeGeometry(curve, 64, study.body.radius, 36),
        study.body.state === "within" ? fitting : state === "seat" ? red : gold,
        "trap",
      );
      hub(inletStop, k.clone().negate(), "trap");
      hub(shoulder, u, "trap");
      if (inlet) {
        const { start, first, second, w, meet, A } = inlet;
        const down = new V(0, -1, 0);
        tube(shower, start, 1.1875, inlet.lip < 0 ? red : gold, "trap");
        const tangent = at(first, w, A);
        elbow(start, tangent, down, w, "trap", true);
        tube(tangent, meet, 1.1875, 0x4b9396, "trap");
        const last = at(second, k, A);
        elbow(meet, last, w, k, "trap", true);
        tube(last, inletStop, 1.1875, 0x4b9396, "trap");
        if (lens === "trap")
          stage.add(meet, "2 × 326", 36, 13, () => focus("route"), "warn");
      } else
        tube(
          shower,
          inletStop,
          1.1875,
          state === "plumb" || state === "deck" ? red : gold,
          "trap",
        );
      const rim = mesh(
        new T.RingGeometry(holeDiameter / 2, 2.7, 64),
        0xc8d4da,
        "trap",
      );
      rim.rotation.x = -Math.PI / 2;
      rim.position.copy(shower);
      rim.position.y += 0.012;
      if (lens === "trap") {
        const shape = new T.Shape();
        shape.moveTo(-3, -5);
        shape.lineTo(3, -5);
        shape.lineTo(3, 5);
        shape.lineTo(-3, 5);
        shape.closePath();
        const hole = new T.Path();
        hole.absarc(0, 0, holeDiameter / 2, 0, 2 * Math.PI, false);
        shape.holes.push(hole);
        const slab = mesh(
          new T.ExtrudeGeometry(shape, {
            depth: a.deck,
            bevelEnabled: false,
            curveSegments: 40,
          }),
          0xe1ba88,
          "trap",
        );
        slab.position.set(shower.x, 0, shower.z);
        slab.rotation.x = -Math.PI / 2;
        slab.material.transparent = true;
        slab.material.opacity = 0.52;
        slab.material.depthWrite = false;
      }
      if (lens === "trap") {
        const y = -study.body.height;
        const deck = mesh(
          new T.BoxGeometry(7, 0.12, 15),
          study.body.state === "within" ? mint : red,
          "trap",
          false,
        );
        deck.position.set(shower.x, y - 0.06, shower.z + sign * 3);
        deck.material.transparent = true;
        deck.material.opacity = 0.32;
        deck.material.depthWrite = false;
        const x = shower.x - hand * 3.5;
        tube(
          new V(x, y, deck.position.z - 7.5),
          new V(x, y, deck.position.z + 7.5),
          0.03,
          study.body.state === "within" ? mint : red,
          "trap",
          false,
        );
        stage.add(
          new V(x, y, deck.position.z),
          "Ceiling limit",
          24,
          37,
          () => focus("route"),
          study.body.state === "within" ? "pass" : "warn",
        );
        stage.add(
          shower,
          inlet ? "Plumb drop" : a.tilt.toFixed(3) + "° tilt",
          42,
          -39,
          () => focus("route"),
          "warn",
        );
      } else {
        stage.add(shower, "Shower", sign * 34, -42, () => focus("trap"));
        stage.add(
          join,
          "601 · wye",
          -sign * 38,
          -45,
          () => focus("joint"),
          "pass",
        );
        if (lens === "end" || lens === "joint")
          stage.add(turn, "321 · 45°", 28, 52, () => focus("route"), "pass");
        if (lens !== "joint")
          stage.add(
            e,
            state === "hit" ? "Blocked" : "Check bay",
            sign * 26,
            52,
            () => focus("end"),
            "warn",
          );
      }
    } else {
      tube(upstream.a, downstream.b, 1.75, abs, "joint");
      stage.add(downstream.b, "Main end", 35, 45, () => focus("route"), "warn");
    }
    if (move) {
      const side = -hand,
        view = new V(side, 1.38, sign * 0.37);
      if (low && ["rise", "bore", "wall"].includes(lens))
        aimLow(stage, low, lens);
      else if (vent && ["rise", "bore", "wall"].includes(lens))
        aimVent(stage, vent, lens, side);
      else if (lens === "trap" && clear)
        stage.move(
          at(a.corner, u, 2.9),
          inlet
            ? new V(side * 0.33, 0.07, -sign)
            : new V(side, 0.36, -sign * 0.26),
          19,
          19,
        );
      else if (lens === "joint" && clear)
        stage.move(join, new V(side, 1.4, sign * 0.55), 36, 33);
      else if (lens === "end")
        stage.move(
          e
            .clone()
            .addScaledVector(
              v,
              clear ? Math.max(4, (turn.z - edge) * sign * 0.45) : 0,
            ),
          new V(side, 1.2, sign * 0.51),
          clear ? Math.max(42, (turn.z - edge) * sign + 23) : 42,
          38,
        );
      else if (lens === "plan")
        stage.move(
          mid,
          new V(side * 0.001, 1, 0),
          run + 28,
          (width + 28) * 1.28,
        );
      else
        stage.move(mid, view, run + width * 0.52 + 26, width + run * 0.27 + 50);
    }
    stage.renderer.shadowMap.needsUpdate = true;
    stage.showTags(tags);
  };
  return { draw, zoom: stage.zoom };
}

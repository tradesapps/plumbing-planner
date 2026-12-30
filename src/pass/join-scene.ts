import * as T from "three";
import { Vector3 as V } from "three";
import { dispose, workbench } from "../wall/workbench";
import { timber } from "../wall/wood";
import type { Connection } from "./connection";
import type { Receiver } from "./receiver";
export type Lens = "route" | "plan" | "turn" | "joint" | "bore";
import { pipeMesh } from "./pipe-mesh";
const at = (p: V, u: V, d: number) => p.clone().addScaledVector(u, d);
export function joinScene(
  host: HTMLElement,
  focus: (l: Lens, i?: number) => void,
) {
  let frame = new T.Group(),
    route = new T.Group();
  const stage = workbench<string>(
    host,
    (k) => {
      if (k.startsWith("j")) focus("bore", +k.slice(1));
      else focus(k as Lens);
    },
    () => [route, frame],
  );
  stage.renderer.domElement.setAttribute(
    "aria-label",
    "Orbit the joists and drain. Select a member or a fitting for a close view.",
  );
  const { fitting, band, abs, pipe, gold, mint, red, mesh, tube, hub, elbow } =
    pipeMesh(() => route);
  let prior = "";
  function draw(
    original: Receiver,
    q: Connection,
    lens: Lens,
    n: number,
    wood: boolean,
    tags: boolean,
    move: boolean,
  ) {
    const { site: r, plan: p } = q;
    const { section: s, main: m, boresZ: z } = r;
    const gates = s.gates,
      half = s.width / 2,
      center = (i: number) => new V(gates[i].x, -gates[i].depth, z);
    const side = Math.sign(m.x - gates.at(-1)!.x);
    const key = JSON.stringify([r, wood, lens === "bore" ? n : null]);
    if (key !== prior) {
      prior = key;
      dispose(frame);
      frame = new T.Group();
      stage.scene.add(frame);
      if (wood)
        gates.forEach((h, i) => {
          if (lens === "bore" && n !== i) return;
          const id = "j" + i;
          const plank = timber(
            {
              id,
              label: "Joist",
              kind: "joist",
              box: {
                min: { x: h.x - half, y: -s.joistDepth, z: 0 },
                max: { x: h.x + half, y: 0, z: r.extent },
              },
              depthIn: s.joistDepth,
              thicknessIn: s.width,
              engineered: false,
              bearing: false,
            },
            {
              id: "hole" + id,
              memberId: id,
              memberKind: "joist",
              memberIndex: h.index,
              center: center(i),
              axis: "x",
              diameterIn: h.diameter,
              status: "existing",
            },
            false,
          );
          plank.userData.part = id;
          frame.add(plank);
        });
    }
    dispose(route);
    route = new T.Group();
    stage.scene.add(route);
    stage.clearTags();
    const { feed, parallel, link, upstream, downstream } = p.pipes;
    const { u, v, b } = p.axes;
    const color =
      q.reason === "wood" ? red : q.reason === "allowance" ? gold : mint;
    gates.forEach((h, i) => {
      if (lens === "bore" && n !== i) return;
      const id = "j" + i;
      const sc = q.screen.rows[i];
      for (const d of [1, -1]) {
        const ring = mesh(
          new T.RingGeometry(
            h.diameter / 2,
            h.diameter / 2 + (lens === "bore" ? 0.045 : 0.125),
            64,
          ),
          q.draw ? (sc.gap < 0 ? red : sc.extra < 0 ? gold : mint) : band,
          id,
          false,
        );
        ring.rotation.y = Math.PI / 2;
        ring.position.copy(center(i));
        ring.position.x += d * (half + 0.008);
        if (q.opts.scenario !== "entered" && lens === "bore" && d === side) {
          const old = original.section.gates[i];
          const ghost = mesh(
            new T.RingGeometry(
              old.diameter / 2 - 0.018,
              old.diameter / 2 + 0.018,
              64,
            ),
            0xffffff,
            id,
            false,
          );
          ghost.position.copy(ring.position);
          ghost.position.y = -old.depth;
          ghost.position.x += d * 0.01;
          ghost.rotation.y = Math.PI / 2;
          ghost.material.depthTest = false;
          ghost.renderOrder = 3;
        }
      }
    });
    if (lens !== "bore") {
      if (q.draw) {
        tube(upstream.a, upstream.b, 1.75, abs, "joint");
        tube(downstream.a, downstream.b, 1.75, abs, "joint");
        tube(upstream.b, downstream.a, 1.81, fitting, "joint");
        tube(p.joint, link.b, 1.25, fitting, "joint");
        hub(upstream.b, v.clone().negate(), "joint", true);
        hub(downstream.a, v, "joint", true);
        hub(link.b, b.clone().negate(), "joint");
        tube(parallel.a, parallel.b, 1.1875, pipe, "turn");
        tube(link.a, link.b, 1.1875, mint, "joint");
        elbow(feed.b, parallel.a, u, v, "turn");
        elbow(parallel.b, link.a, v, b, "joint");
        for (const pt of [at(parallel.a, v, 1), at(parallel.b, v, -1)])
          tube(pt, at(pt, v, 0.12), 1.201, mint, "turn", false);
      } else tube(upstream.a, downstream.b, 1.75, abs, "joint");
    }
    const pinned = q.opts.hold;
    if (lens === "bore" && (q.draw || pinned)) {
      const base = (pinned ?? feed).a;
      const dir = (pinned ?? feed).b.clone().sub(base).normalize();
      const point = at(base, dir, (gates[n].x - base.x) / dir.x);
      const end = at(point, dir, half + 0.18);
      tube(at(point, dir, -2), end, 1.1875, pinned ? gold : pipe, "j" + n);
      tube(end, at(end, dir, 0.005), 1.03, 0x101d23, "j" + n);
      stage.add(end, "J" + gates[n].index, 90, -72, () => focus("route"));
    } else if (pinned || q.draw) {
      const active = pinned ?? feed;
      tube(active.a, active.b, 1.1875, pinned ? gold : pipe, "route");
      if (q.draw)
        for (const i of [0, gates.length - 1]) {
          const h = gates[i];
          const t = (h.x - p.entry.x) / u.x;
          for (const d of [-1, 1])
            tube(
              at(p.entry, u, t + d * 0.96),
              at(p.entry, u, t + d * 1.12),
              1.21,
              color,
              "j" + i,
              false,
            );
        }
    }
    if (q.draw && lens !== "bore") {
      stage.add(
        p.first,
        "304 · long turn",
        -40,
        -52,
        () => focus("turn"),
        "pass",
      );
      stage.add(p.joint, "601 · tie-in", 25, 55, () => focus("joint"), "pass");
      if (lens === "joint")
        stage.add(p.second, "321 · 45°", -20, -52, () => focus("route"));
      stage.add(
        center(n),
        "J" + gates[n].index + (pinned ? " · held" : ""),
        25,
        -54,
        () => focus("bore", n),
        pinned ? "warn" : "",
      );
    } else if (lens !== "bore") {
      stage.add(
        center(gates.length - 1),
        q.reason === "pin" ? "Held feed" : "Check turn",
        40,
        -54,
        () => focus("turn"),
        "warn",
      );
    }
    if (move) {
      const total = Math.abs(m.x - gates[0].x) + 14;
      const span = Math.abs(p.joint.z - z) + 42;
      const middle = new V(
        (m.x + gates[0].x) / 2 - 4 * side,
        -5,
        (p.joint.z + z) / 2,
      );
      if (lens === "bore")
        stage.move(center(n), new V(side, 0.035, -0.05), 7.7, 6);
      else if (lens === "turn")
        stage.move(
          q.draw ? p.first : center(gates.length - 1),
          new V(side, 1.35, -0.68),
          35,
          25,
        );
      else if (lens === "joint")
        stage.move(
          q.draw ? p.joint.clone().lerp(p.second, 0.45) : p.joint,
          new V(side, 1.15, 0.58),
          35,
          25,
        );
      else if (lens === "plan")
        stage.move(middle, new V(side * 0.002, 1, 0), span, total + 16);
      else
        stage.move(
          middle,
          new V(side, 1.39, -0.51),
          span + total * 0.23,
          0.55 * span + total * 0.9,
        );
    }
    stage.renderer.shadowMap.needsUpdate = true;
    stage.showTags(tags);
  }
  return { draw, zoom: stage.zoom };
}

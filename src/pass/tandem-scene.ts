import { infillMotion, sleeveLength, type Insert } from "./infill";
import { stagePose, type Stroke } from "./seat-b";
import type { CrossingB } from "./cross-b";
import { dropWall, boreRadius, type DropB } from "./drop-b";
import type { Combined } from "./combine";
import * as T from "three";
import { Vector3 as V } from "three";
import { dispose, workbench } from "../wall/workbench";
import { sectionScene, type View } from "./section-scene";
import { pipeMesh } from "./pipe-mesh";
import { port, type Tandem } from "./tandem";
export type Camera =
  View | "splice" | "top" | "bridge" | "drop" | "joints" | "conflict" | "b";
export function tandemScene(el: HTMLElement, focus: (v: Camera) => void) {
  let parts = new T.Group();
  const stage: ReturnType<typeof workbench> = workbench<Camera>(
    el,
    focus,
    () => [parts, ...existing.groups()],
  );
  const existing = sectionScene(el, focus, stage);
  stage.renderer.domElement.setAttribute(
    "aria-label",
    "Two graded branches on one main. Orbit or pick either connection.",
  );
  const { tube, mesh, elbow, hub, red, gold, fitting } = pipeMesh(() => parts);
  function draw(
    q: Tandem,
    view: Camera,
    wood: boolean,
    tags: boolean,
    move: boolean,
    tie?: Combined,
    drop?: DropB,
    over?: CrossingB,
    stroke?: Stroke,
    split?: { fit: Insert; position: number },
    ventLabel = "Fixed vent",
  ) {
    const { A, B, main, crossing, collision, kind } = q;
    const approach =
      view === "splice" ||
      view === "top" ||
      view === "bridge" ||
      view === "drop" ||
      view === "far" ||
      view === "joints" ||
      view === "conflict" ||
      view === "b";
    // In the overlap example draw proposals at both stations. Only a
    // connected proposal supplies a cut list for the shared receiver.
    const cold = A.t < B.t ? A : B,
      hot = cold === A ? B : A;
    const cuts = main ?? [
      cold.pipes.upstream,
      hot.pipes.downstream,
      ...(Math.abs(q.delta) > 5
        ? [{ a: cold.pipes.downstream.a, b: hot.pipes.upstream.b }]
        : []),
    ];
    existing.draw(
      { row: q.row, header: false },
      approach ? "whole" : view,
      wood,
      tags,
      move && !approach,
      tie ? [B.pipes.upstream, B.pipes.downstream] : cuts,
      tie ? { stop: tie.diagonal.b, main: B.join } : undefined,
      drop
        ? { p: dropWall, r: boreRadius, section: view === "drop" }
        : undefined,
    );
    dispose(parts);
    parts = new T.Group();
    stage.scene.add(parts);
    const { feed, diagonal, upstream, downstream } = B.pipes;
    if (over) {
      const pose = stroke ? stagePose(stroke.seat, stroke.fraction) : undefined;
      const motion = split
        ? infillMotion(split.fit, split.position)
        : undefined;
      const at = (p: V, lift = motion?.fall ?? pose?.group ?? 0) =>
        p.clone().setY(p.y + lift);
      if (stroke) {
        const cap = mesh(
          new T.BoxGeometry(9, 0.45, 5.5),
          stroke.seat.pass ? 0x527c83 : red,
          "bridge",
        );
        cap.position.set(over.end.x, stroke.seat.ceiling + 0.225, 0.75);
      }
      const c = over.connector;
      tube(c.a, c.b, 1.46, fitting, "bridge");
      for (const [i, p] of over.pipes.entries()) {
        if (i === 0 && split && motion) {
          const { s, t } = split.fit;
          const loc = (y: number, z = 0) => new V(p.a.x, y, p.a.z + z);
          const id = "splice";
          tube(at(p.a, motion.rise), loc(s + motion.rise), 1.1875, gold, id);
          tube(loc(t + motion.fall), at(p.b), 1.1875, gold, id);
          if (motion.show)
            tube(
              loc(s, motion.front),
              loc(t, motion.front),
              1.1875,
              0xfef5ce,
              id,
            );
          for (const { dy, dz, visible } of [
            motion.lowSleeve,
            motion.highSleeve,
          ])
            if (visible) {
              tube(
                loc(dy - sleeveLength / 2, dz),
                loc(dy + sleeveLength / 2, dz),
                1.5,
                0x2ac8b5,
                id,
              );
              tube(
                loc(dy - 0.035, dz),
                loc(dy + 0.035, dz),
                1.502,
                0x153e45,
                id,
              );
            }
          continue;
        }
        const lift =
          i === 4 ? (motion ? 0 : pose?.top) : (motion?.fall ?? pose?.group);
        if (lift !== null)
          tube(
            at(p.a, lift),
            at(p.b, lift),
            1.1875,
            over.clearance < 0 && i === over.corners.length / 2
              ? red
              : over.top && i === 4
                ? 0x82c8ff
                : gold,
            over.top && i === 4 ? "top" : "bridge",
          );
        if (i > 0)
          elbow(
            at(over.pipes[i - 1].b),
            at(p.a),
            over.axes[i - 1],
            over.axes[i],
            "bridge",
          );
      }
      if (view === "bridge" && wood) {
        const outline = new T.LineSegments(
          new T.EdgesGeometry(new T.BoxGeometry(14.5, 29, 3.5 + over.extra)),
          new T.LineBasicMaterial({ color: 0x93c8df }),
        );
        outline.position.set(19.25, over.ventPoint.y, (3.5 - over.extra) / 2);
        parts.add(outline);
      }
    }
    if (drop) {
      const {
        check: { axes },
        starts,
        ends,
        centers,
        coupling,
        feedCut,
      } = drop;
      for (let i = 0; i < drop.parts.length; i++) {
        const u = axes[i],
          v = axes[i + 1],
          a = ends[i],
          b = starts[i + 1];
        if (drop.plan.cuts[i] === null) {
          // The upstream spigot seats in the previous hub. Match its
          // tangent by continuing straight to the shorter arc setback.
          const tangent = centers[i]
            .clone()
            .addScaledVector(u, -centers[i].distanceTo(b));
          tube(a, tangent, 1.1875, fitting, "drop");
          elbow(
            b,
            tangent,
            v.clone().negate(),
            u.clone().negate(),
            "drop",
            true,
          );
        } else {
          tube(starts[i], a, 1.1875, drop.pass ? gold : red, "drop");
          elbow(a, b, u, v, "drop");
        }
      }
      if (coupling) {
        tube(starts[drop.parts.length], coupling.before, 1.1875, gold, "drop");
        tube(
          coupling.start.clone().addScaledVector(B.v, 0.05),
          coupling.end.clone().addScaledVector(B.v, -0.05),
          1.46,
          fitting,
          "b",
        );
        for (const [a, d] of [
          [coupling.start, 0.11],
          [coupling.end, -0.11],
        ] as const)
          tube(a, a.clone().addScaledVector(B.v, d), 1.49, 0x62bdf0, "b");
      }
      tube(feedCut.a, feedCut.b, 1.1875, coupling ? 0x62bdf0 : gold, "b");
    } else tube(port, tie?.feed.b ?? feed.b, 1.1875, gold, "b");
    if (tie) {
      tube(tie.feed.b, tie.link.a, 1.28, fitting, "conflict");
      tube(tie.link.a, tie.link.b, 1.1875, gold, "conflict");
      tube(tie.diagonal.b, tie.join, 1.28, fitting, "conflict");
      hub(tie.diagonal.b, A.b.clone().negate(), "conflict");
      hub(tie.feed.b, B.v.clone().negate(), "conflict");
      hub(tie.link.a, B.v, "conflict");
    }
    elbow(feed.b, diagonal.a, B.v, B.b, "b");
    tube(diagonal.a, diagonal.b, 1.1875, gold, "joints");
    tube(upstream.b, downstream.a, 1.805, fitting, "joints");
    tube(B.join, diagonal.b, 1.25, fitting, "joints");
    hub(upstream.b, B.v.clone().negate(), "joints", true);
    hub(downstream.a, B.v, "joints", true);
    hub(diagonal.b, B.b.clone().negate(), "joints");
    const center = A.join.clone().lerp(B.join, 0.5);
    if (q.extent && view === "conflict" && (main || q.exposed > 0)) {
      for (const branch of [A, B]) {
        const lo = branch.join.clone().addScaledVector(branch.v, -5.62);
        const hi = branch.join.clone().addScaledVector(branch.v, 2.38);
        const form = tube(lo, hi, 2.25, 0x80f7dc, "conflict", false);
        form.material.transparent = true;
        form.material.opacity = 0.2;
        form.material.depthWrite = false;
        for (const p of [lo, hi]) {
          const ring = mesh(
            new T.TorusGeometry(2.25, 0.036, 12, 80),
            0x92ffdd,
            "conflict",
            false,
          );
          ring.position.copy(p);
          ring.quaternion.setFromUnitVectors(new V(0, 0, 1), branch.v);
        }
      }
    }
    if (!main && !tie && !(q.extent && q.exposed > 0)) {
      const ring = mesh(
        new T.TorusGeometry(collision ? 2.6 : 3.5, 0.13, 12, 60),
        kind === "unresolved" ? gold : red,
        "conflict",
        false,
      );
      ring.position.copy(collision ? crossing : center);
      ring.rotation.x = Math.PI / 2;
    }
    if (approach) {
      stage.clearTags();
      const midpoint = tie
        ? tie.join
        : main
          ? main[1].a.clone().lerp(main[1].b, 0.5)
          : collision
            ? crossing
            : center;
      if (view === "splice" && over && split) {
        const { s, t } = split.fit;
        const p = over.start.clone();
        if (move)
          stage.move(
            p
              .clone()
              .setY((s + t) / 2)
              .setZ(3.75),
            new V(-0.82, 0.16, 1),
            23,
            21,
          );
        stage.add(p.clone().setY(s), "Lower seam", 55, 34, () =>
          focus("splice"),
        );
        stage.add(p.clone().setY(t), "Upper seam", -55, -35, () =>
          focus("splice"),
        );
      } else if (view === "top" && over && over.pipes.length === 5) {
        const last = over.pipes[4];
        if (move)
          stage.move(over.end.clone().setY(43), new V(-0.67, 0.14, -1), 29, 29);
        stage.add(
          last.b,
          over.top
            ? over.top.installed
              ? "Installed end"
              : "Pinned end"
            : "Free end",
          54,
          30,
          () => focus("top"),
        );
        stage.add(last.a, "Socket stop", -45, -44, () => focus("top"));
        stage.add(over.pipes[3].a, "Return", 52, 42, () => focus("bridge"));
      } else if (view === "bridge" && over && stroke) {
        if (move)
          stage.move(over.end.clone().setY(48), new V(-0.6, 0.1, -1), 23, 23);
        stage.add(
          over.end,
          "Overhead limit",
          58,
          -34,
          () => focus("bridge"),
          stroke.seat.pass ? "pass" : "warn",
        );
        stage.add(over.corners[3], "Last socket", -52, 38, () =>
          focus("bridge"),
        );
      } else if (view === "bridge" && over) {
        const p = over.ventPoint;
        if (move) stage.move(p, new V(-0.73, 0.28, -1), 33, 31);
        stage.add(
          p.clone().addScaledVector(over.bay.u, -5),
          ventLabel,
          24,
          -56,
          () => focus("wall"),
        );
        stage.add(
          over.pipes[Math.floor(over.pipes.length / 2)].b
            .clone()
            .lerp(over.pipes[Math.floor(over.pipes.length / 2)].a, 0.5),
          over.clearance < 0
            ? "Overlap"
            : over.wall < 0
              ? "Beyond wall"
              : "B · offset",
          -52,
          46,
          () => focus("bridge"),
          over.pass ? "pass" : "warn",
        );
      } else if (view === "drop" && drop) {
        if (move) stage.move(new V(24, -1.5, 9), new V(1, -0.21, 0.85), 27, 23);
        stage.add(
          drop.ends[0],
          drop.check.deckGap < 0 ? "Deck overlap" : "319 · 60°",
          42,
          -44,
          () => focus("drop"),
          drop.check.deckGap < 0 ? "warn" : "",
        );
        stage.add(
          drop.centers[drop.parts.length - 1],
          drop.parts.at(-1) === 326 ? "326 · direct" : "324 · hub",
          25,
          52,
          () => focus("b"),
          drop.pass ? "pass" : "warn",
        );
      } else if (view === "b") {
        if (move)
          stage.move(
            port,
            new V(-0.48, 1, 0.73),
            drop ? 18 : 42,
            drop ? 16 : 35,
          );
        stage.add(
          port,
          drop
            ? drop.coupling
              ? "100 · held feed"
              : "Uncut through here"
            : "Fixed 2″ end",
          34,
          -48,
          () => focus(drop ? "drop" : "whole"),
        );
      } else {
        if (move) {
          if (view === "joints" || view === "far") {
            const low = Math.min(A.turn.z, B.turn.z),
              high = Math.max(A.join.z, B.join.z);
            stage.move(
              new V(21, -7, (low + high) / 2),
              new V(-0.25, 1, 0.08),
              Math.max(72, high - low + 27),
              72,
            );
          } else
            stage.move(
              midpoint,
              new V(-0.73, 0.66, 0.4),
              Math.max(26, tie || collision ? 26 : Math.abs(q.delta) + 14),
              27,
            );
        }
        if (view === "conflict")
          stage.add(
            midpoint,
            tie
              ? "600 wye"
              : main
                ? q.extent
                  ? `${q.exposed.toFixed(3)}″ between lips`
                  : "Shared cut"
                : q.extent && q.exposed > 0
                  ? `${q.exposed.toFixed(4)}″ · short reserve`
                  : collision
                    ? "Pipes cross"
                    : kind === "short"
                      ? "Short link"
                      : "Check profile",
            28,
            -54,
            () => focus("joints"),
            tie || main ? "pass" : "warn",
          );
        else {
          stage.add(
            A.pipes.diagonal.a,
            "Shower",
            24,
            46,
            () => focus("section"),
            "pass",
          );
          stage.add(B.pipes.feed.b, "Branch B", -28, 48, () => focus("b"));
          stage.add(
            midpoint,
            tie
              ? "600 wye"
              : main
                ? "Shared cut"
                : collision
                  ? "Crossing"
                  : kind === "short"
                    ? "Spacing"
                    : "Check profile",
            24,
            -48,
            () => focus("conflict"),
            tie || main ? "pass" : "warn",
          );
        }
      }
      stage.showTags(tags);
    } else if (view === "whole")
      stage.add(
        drop ? drop.centers[2] : port,
        "Branch B",
        25,
        -59,
        () => focus(drop ? "drop" : "b"),
        "warn",
      );
    stage.renderer.shadowMap.needsUpdate = true;
    stage.render();
  }
  return { draw, zoom: stage.zoom };
}

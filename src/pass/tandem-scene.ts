import * as T from "three";
import { Vector3 as V } from "three";
import { dispose, workbench } from "../wall/workbench";
import { sectionScene, type View } from "./section-scene";
import { pipeMesh } from "./pipe-mesh";
import { port, type Tandem } from "./tandem";
export type Camera = View | "joints" | "conflict" | "b";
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
  ) {
    const { A, B, main, crossing, collision, kind } = q;
    const approach = view === "joints" || view === "conflict" || view === "b";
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
      cuts,
    );
    dispose(parts);
    parts = new T.Group();
    stage.scene.add(parts);
    const { feed, diagonal, upstream, downstream } = B.pipes;
    tube(port, feed.b, 1.1875, gold, "b");
    elbow(feed.b, diagonal.a, B.v, B.b, "b");
    tube(diagonal.a, diagonal.b, 1.1875, gold, "joints");
    tube(upstream.b, downstream.a, 1.805, fitting, "joints");
    tube(B.join, diagonal.b, 1.25, fitting, "joints");
    hub(upstream.b, B.v.clone().negate(), "joints", true);
    hub(downstream.a, B.v, "joints", true);
    hub(diagonal.b, B.b.clone().negate(), "joints");
    const center = A.join.clone().lerp(B.join, 0.5);
    if (!main) {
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
      const midpoint = main
        ? main[1].a.clone().lerp(main[1].b, 0.5)
        : collision
          ? crossing
          : center;
      if (view === "b") {
        if (move) stage.move(port, new V(-0.48, 1, 0.73), 42, 35);
        stage.add(port, "Fixed 2″ end", 34, -48, () => focus("whole"));
      } else {
        if (move) {
          if (view === "joints") {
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
              Math.max(26, collision ? 26 : Math.abs(q.delta) + 14),
              27,
            );
        }
        if (view === "conflict")
          stage.add(
            midpoint,
            main
              ? "Shared cut"
              : collision
                ? "Pipes cross"
                : kind === "short"
                  ? "Short link"
                  : "Check profile",
            28,
            -54,
            () => focus("joints"),
            main ? "pass" : "warn",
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
            main
              ? "Shared cut"
              : collision
                ? "Crossing"
                : kind === "short"
                  ? "Spacing"
                  : "Check profile",
            24,
            -48,
            () => focus("conflict"),
            main ? "pass" : "warn",
          );
        }
      }
      stage.showTags(tags);
    } else if (view === "whole")
      stage.add(port, "Branch B", 25, -59, () => focus("b"), "warn");
    stage.renderer.shadowMap.needsUpdate = true;
    stage.render();
  }
  return { draw, zoom: stage.zoom };
}

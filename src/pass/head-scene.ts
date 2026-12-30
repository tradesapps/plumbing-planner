import * as T from "three";
import { Vector3 as V } from "three";
import { timber } from "../wall/wood";
import { workbench, dispose } from "../wall/workbench";
import { pipeMesh } from "./pipe-mesh";
import type { Head } from "./head";
import { plumb } from "./riser";
export type Lens = "wall" | "plan" | "turn" | "post" | "end";
export function headScene(
  el: HTMLElement,
  focus: (p: Lens) => void,
  shared?: ReturnType<typeof workbench>,
) {
  let parts = new T.Group();
  const stage = shared ?? workbench<Lens>(el, focus, () => [parts]);
  stage.renderer.domElement.setAttribute(
    "aria-label",
    "Orbit the upper vent. Select a turn, stud or terminal.",
  );
  const grid = stage.scene.children.find((m) => m instanceof T.GridHelper);
  if (grid) grid.visible = false;
  const { elbow, tube, mint, gold, red, mesh } = pipeMesh(() => parts);
  function draw(
    q: Head,
    lens: Lens,
    index: number,
    wood: boolean,
    tags: boolean,
    move: boolean,
  ) {
    dispose(parts);
    parts = new T.Group();
    stage.scene.add(parts);
    stage.clearTags();
    const { start, seat, leave, enter, end, mid, corner, out, base, hits } = q;
    const { bay, wall } = base.h.low;
    const D = wall.face,
      w = bay.studWidth;
    const mark = q.fitting?.join ?? end;
    const dir = Math.sign(mark.x - start.x),
      low = Math.min(mark.x, start.x) - 8,
      high = Math.max(mark.x, start.x) + 8;
    const held = base.t.seat;
    const sill = shared ? base.t.trial.slab : 8;
    const tag = (v: V, s: string, x: number, y: number, k: Lens, tone = "") =>
      stage.add(v, s, x, y, () => focus(k), tone);
    const color =
      q.status === "conditional" ? mint : q.status === "blocked" ? red : gold;
    const hit = hits[index];
    for (const [i, x] of bay.studs.entries()) {
      if (x < low || x > high) continue;
      if (lens === "end" && dir * (x - mark.x) > 0) continue;
      const id = "wall" + i;
      const h = hits.find((h) => Math.abs(h.p.x - x) < 1e-7);
      if (wood) {
        // Rotate a board's length onto Y and its drilled axis onto X.
        const post = timber(
          {
            id,
            label: "Stud",
            kind: "stud",
            box: {
              min: { x: sill, y: -w / 2, z: 0 },
              max: { x: 43, y: w / 2, z: D },
            },
            depthIn: D,
            thicknessIn: w,
            engineered: false,
            bearing: false,
          },
          h && h.wood >= 0 && q.allowed
            ? {
                id: "opening" + i,
                memberId: id,
                memberKind: "stud",
                memberIndex: i,
                center: new V(h.p.y, 0, h.p.z),
                axis: "x",
                diameterIn: q.diameter,
                status: "proposed",
              }
            : undefined,
          false,
        );
        post.rotation.z = Math.PI / 2;
        post.position.set(x, (43 + sill) / 2, D / 2);
        post.userData.part = "post";
        parts.add(post);
      }
      if (h)
        for (const s of [-1, 1]) {
          const ring = mesh(
            new T.TorusGeometry(q.diameter / 2, 0.036, 10, 72),
            h.wood < 0 || !q.allowed || h.gap < 0
              ? red
              : h.reserve < 0
                ? gold
                : mint,
            "post",
            false,
          );
          ring.position.copy(h.p);
          ring.position.x += s * (w / 2 + 0.015);
          ring.rotation.y = Math.PI / 2;
        }
    }
    if (!shared) tube(held, start, 0.95, 0x53baf1, "turn");
    tube(held, held.clone().addScaledVector(plumb, 0.09), 1.06, gold, "turn");
    elbow(start, leave, plumb, mid, "turn", false, true);
    tube(leave, enter, 0.95, q.edge < 0 ? red : mint, "turn");
    elbow(enter, seat, mid, out, "turn", false, true);
    tube(seat, end, 0.95, color, "end");
    if (q.fitting) {
      const f = q.fitting;
      const { hub, abs, band, fitting } = pipeMesh(() => parts);
      const street = f.part === "323";
      const ray = f.third.clone().addScaledVector(f.branch, f.inlet);
      elbow(end, ray, out, f.branch, "end", street, true);
      if (street) tube(ray, f.spigot, 0.95, abs, "end");
      else tube(f.spigot, f.branchStop, 0.95, mint, "end");
      tube(f.branchStop, mark, 1.03, fitting, "end");
      hub(f.branchStop, f.branch.clone().negate(), "end", false, true);
      tube(f.below, f.above, 1.29, fitting, "end");
      for (const sign of [1, -1]) {
        const p = sign > 0 ? f.above : f.below;
        const at = (d: number) => p.clone().addScaledVector(plumb, sign * d);
        tube(p, at(7), 1.1875, f.pipe < 0 ? red : abs, "end");
        tube(at(-0.48), at(0.75), 1.46, f.barrel < 0 ? red : fitting, "end");
        tube(at(0.66), at(0.75), 1.5, band, "end");
      }
      const highPoint = f.bend < 0 ? f.third : f.join;
      if (lens === "end" || lens === "plan") {
        const p = highPoint.clone();
        p.z = highPoint.z > D / 2 ? D : 0;
        tube(
          highPoint,
          p,
          0.033,
          f.bend < 0 || f.barrel < 0 ? red : gold,
          "end",
          false,
        );
      }
    } else {
      tube(end, end.clone().addScaledVector(out, 0.02), 0.74, 0x1f3035, "end");
      // Only a datum, no implicit fitting or assumed vent diameter.
      for (let j = -9; j <= 9; j++)
        tube(
          end.clone().addScaledVector(plumb, j),
          end.clone().addScaledVector(plumb, j + 0.46),
          0.055,
          0x527185,
          "end",
          false,
        );
    }
    for (const z of [0, D]) {
      const face = mesh(
        new T.BoxGeometry(high - low, 43 - sill, 0.02),
        0x7baccd,
        "wall",
      );
      if (shared) face.raycast = () => {};
      face.position.set((high + low) / 2, (43 + sill) / 2, z);
      face.material.transparent = true;
      face.material.opacity = 0.055;
      face.material.depthWrite = false;
      const border = new T.LineSegments(
        new T.EdgesGeometry(face.geometry),
        new T.LineBasicMaterial({
          color: 0x628594,
          transparent: true,
          opacity: 0.6,
        }),
      );
      face.add(border);
    }
    if (lens === "turn") {
      tag(start, "Held end", -30, 44, "wall");
      tag(
        corner,
        q.edge < 0 ? "Outside wall" : "Two 45° bends",
        30,
        -48,
        "plan",
        q.edge < 0 ? "warn" : "pass",
      );
    } else if (lens === "post" && hit) {
      tag(hit.p, "Stud " + (index + 1), 27, -56, "wall");
    } else if (lens === "end") {
      if (q.fitting) {
        tag(mark, "601 wye", dir * 40, -46, "wall");
        tag(
          q.fitting.third,
          q.fitting.part + (q.fitting.bend < 0 ? " · outside" : " · bend"),
          -dir * 32,
          48,
          "plan",
          q.fitting.bend < 0 ? "warn" : "pass",
        );
      } else tag(end, "Open end", 25, -45, "wall", "warn");
    } else {
      tag(start, "Held riser", 12, 48, "turn");
      tag(mark, q.fitting ? "601 wye" : "Stack mark", -16, -48, "end", "warn");
      if (hit)
        tag(
          hit.p,
          hits.length + (shared ? " fixed holes" : " proposed"),
          0,
          -40,
          "post",
        );
    }
    if (move) {
      const center = start.clone().lerp(mark, 0.5);
      const span = high - low + 4;
      if (lens === "plan") stage.move(center, new V(0, 1, 0.012), span, 15);
      else if (lens === "turn")
        stage.move(
          start.clone().lerp(corner, 0.55),
          new V(dir * 0.51, 0.44, 1),
          16,
          16,
        );
      else if (lens === "post" && hit)
        stage.move(hit.p, new V(-dir, 0.24, 0.4), 10, 11);
      else if (lens === "end")
        q.fitting
          ? stage.move(
              end.clone().lerp(mark, 0.52),
              new V(-dir * 0.38, 0.5, 1),
              16,
              16,
            )
          : stage.move(end, new V(dir * 0.55, 1, 0.48), 13, 13);
      else stage.move(center, new V(-0.14, 0.19, 1), span, 43);
    }
    stage.showTags(tags);
    stage.renderer.shadowMap.needsUpdate = true;
  }
  return { draw, groups: () => [parts], zoom: stage.zoom };
}

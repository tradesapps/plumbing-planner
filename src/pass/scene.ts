import * as T from "three";
import { Vector3 as V } from "three";
import { dispose, workbench } from "../wall/workbench";
import { timber } from "../wall/wood";
import type { Profile } from "./profile";
import type { Pass } from "./check";
export type View = "orbit" | "face" | "side";
function circle(r: number) {
  const path = new T.Path();
  path.absarc(0, 0, r, 0, Math.PI * 2, true);
  return path;
}
export function scene(host: HTMLElement, onPick: (k: number) => void) {
  let section = new T.Group();
  const stage = workbench(
    host,
    (id: string) => onPick(Number(id.slice(1))),
    () => [section],
  );
  stage.renderer.domElement.setAttribute(
    "aria-label",
    "Orbit the graded comparison pipe. Select a joist to inspect its opening.",
  );
  const X = new V(1, 0, 0),
    Z = new V(0, 0, 1);
  function draw(
    p: Profile,
    r: Pass,
    selected: number,
    wood: boolean,
    tags: boolean,
    view: View,
  ) {
    dispose(section);
    section = new T.Group();
    stage.scene.add(section);
    stage.clearTags();
    const picked = r.rows[selected];
    const color = (i: number) =>
      r.rows[i].margin >= 0
        ? 0x38dab3
        : r.rows[i].margin +
              (r.projected - r.OD * Math.hypot(1, r.slope)) / 2 >=
            0
          ? 0xffc05a
          : 0xff7056;
    for (const [i, h] of r.rows.entries()) {
      if (view === "face" && i !== selected) continue;
      const id = "j" + i,
        center = new V(h.s, -h.depth, 0);
      const half = p.width / 2;
      if (wood) {
        const board = timber(
          {
            id: "C" + i,
            label: "Joist",
            kind: "joist",
            box: {
              min: { x: h.s - half, y: -p.joistDepth, z: -8 },
              max: { x: h.s + half, y: 0, z: 8 },
            },
            depthIn: p.joistDepth,
            thicknessIn: p.width,
            engineered: false,
            bearing: false,
          },
          {
            id,
            memberId: "C" + i,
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
        section.add(board);
      }
      for (const side of [-1, 1]) {
        const marker = new T.Mesh(
          new T.RingGeometry(
            h.diameter / 2,
            h.diameter / 2 + (selected === i ? 0.16 : 0.09),
            96,
          ),
          new T.MeshBasicMaterial({ color: color(i), side: T.DoubleSide }),
        );
        marker.position.copy(center).addScaledVector(X, side * (half + 0.003));
        marker.quaternion.setFromUnitVectors(Z, X);
        marker.userData.part = id;
        section.add(marker);
      }
      const note =
        h.margin >= 0
          ? "clear"
          : color(i) === 0xffc05a
            ? "allowance"
            : "contact";
      stage.add(
        center,
        `J${h.index} · ${note}`,
        18,
        i % 2 ? 72 : -78,
        () => onPick(i),
        note === "clear" ? "pass" : note === "contact" ? "bad" : "warn",
      );
    }
    const extent = view === "face" ? 1.6 : 5,
      origin = view === "face" ? picked.s : 0;
    const end = view === "face" ? picked.s : r.span;
    const axis = new V(1, -r.slope, 0).normalize();
    const at = (x: number) => new V(x, -r.origin - x * r.slope, 0);
    const shape = new T.Shape();
    shape.absarc(0, 0, r.OD / 2, 0, Math.PI * 2, false);
    shape.holes.push(circle(r.OD / 2 - 0.154));
    const start = at(origin - extent),
      length = start.distanceTo(at(end + extent));
    const shell = new T.ExtrudeGeometry(shape, {
      depth: length,
      bevelEnabled: false,
      curveSegments: 64,
    });
    const pipe = new T.Mesh(
      shell,
      new T.MeshStandardMaterial({
        color: 0x263138,
        roughness: 0.32,
        metalness: 0.14,
      }),
    );
    pipe.quaternion.setFromUnitVectors(Z, axis);
    pipe.position.copy(start);
    pipe.castShadow = pipe.receiveShadow = true;
    section.add(pipe);
    for (const [i, h] of r.rows.entries()) {
      if (view === "face" && selected !== i) continue;
      for (const side of [-1, 1]) {
        const band = new T.Mesh(
          new T.CylinderGeometry(
            r.OD / 2 + 0.008,
            r.OD / 2 + 0.008,
            0.18,
            72,
            1,
            true,
          ),
          new T.MeshStandardMaterial({ color: color(i) }),
        );
        band.quaternion.setFromUnitVectors(new V(0, 1, 0), axis);
        band.position.copy(at(h.s + side * (p.width / 2 + 0.34)));
        band.userData.part = "j" + i;
        section.add(band);
      }
    }
    stage.renderer.shadowMap.needsUpdate = true;
    stage.showTags(tags);
  }
  function frame(p: Profile, r: Pass, view: View, selected: number) {
    const h = r.rows[selected];
    if (view === "face") {
      const side = h.offset >= 0 ? 1 : -1;
      stage.move(new V(h.s, -h.depth, 0), new V(side, 0.016, 0.06), 9, 6);
    } else
      stage.move(
        new V(r.span / 2, -p.joistDepth / 2, 0),
        view === "side" ? new V(0, 0, 1) : new V(0.48, 0.68, 1.18),
        r.span + 17,
        view === "side" ? 17 : 23,
      );
  }
  return { draw, frame, zoom: stage.zoom };
}

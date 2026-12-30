import * as T from "three";
import { Vector3 as V } from "three";
import { workbench, dispose } from "../wall/workbench";
import { plumbing, type Fitting } from "../wall/pvc";
import { timber } from "../wall/wood";
import {
  sides,
  type Side,
  type Assembly,
  type TubeId,
  type Pin,
} from "./assembly";
export type PickId =
  `${Side}.turn1` | `${Side}.turn2` | TubeId | `${Side}.${Fitting}`;
export const views = {
  both: "Both",
  main: "Below floor",
  detail: "Wyes",
  A: "Wall A",
  B: "Wall B",
  all: "Full",
};
export type View = keyof typeof views;
export type Layer = "cut" | "full" | "off";

export function pairScene(el: HTMLElement, pick: (p: PickId) => void) {
  let pipes = new T.Group(),
    wood = new T.Group(),
    rings = new T.Group();
  const { render, move, showTags, zoom, scene, renderer, clearTags, add } =
    workbench(el, pick, () => [pipes, wood]);
  let focus: Side | null = null;
  let r: Assembly,
    mode: View = "both",
    layer: Layer = "cut";
  function frame() {
    // Hide the upper fixtures in an underside cutaway. Their projection
    // through the hidden deck can resemble an extra pipe connection.
    const below = (mode === "detail" || mode === "main") && layer === "cut";
    pipes.traverse((o) => {
      if (o instanceof T.Mesh) {
        const id = o.userData.part.split(".")[1];
        if (focus) {
          o.visible = o.userData.part.startsWith(focus + ".");
          return;
        }
        o.visible = !(
          below && ["K", "T", "H", "stub", "arm", "wall", "vent"].includes(id)
        );
      }
    });
    dispose(wood);
    dispose(rings);
    renderer.shadowMap.needsUpdate = true;
    wood = new T.Group();
    rings = new T.Group();
    scene.add(wood, rings);
    if (focus) {
      const vent = r[focus].model.pipe.vent;
      const plumb = vent.z.clone().setY(vent.a.y);
      function line(from: V, to: V, dash: boolean) {
        const mat = dash
          ? new T.LineDashedMaterial({
              color: 0xffbd62,
              dashSize: 0.65,
              gapSize: 0.45,
              depthTest: false,
            })
          : new T.LineBasicMaterial({ color: 0x006e57, depthTest: false });
        const item = new T.Line(
          new T.BufferGeometry().setFromPoints([from, to]),
          mat,
        );
        item.computeLineDistances();
        item.renderOrder = 20;
        rings.add(item);
      }
      line(vent.z, plumb, true);
      line(vent.a, plumb, false);
      line(vent.a, vent.z, false);
    }
    if (layer === "off") return;
    const cropped = layer === "cut";
    for (const side of sides) {
      if (focus && focus !== side) continue;
      const m = r[side].model;
      for (const item of m.job.site.members.slice(0, 5)) {
        const joist = item.kind === "joist";
        if (joist && side === "B") continue;
        if (cropped && (mode === "main" || mode === "detail") && !joist)
          continue;
        const w = structuredClone(item);
        if (w.kind === "subfloor") {
          // Adjoining panels meet above the main. Only the cutaway crops them.
          const a = side === "A";
          w.box.min.z = cropped ? (a ? 4 : 41) : a ? 0 : 30;
          w.box.max.z = cropped ? (a ? 19 : 56) : a ? 30 : 60;
          if (cropped) {
            w.box.max.x = a ? 34 : 40;
            w.box.min.x = a ? 0 : 6;
          }
        }
        const bore = m.bores.find((q) => q.bore.memberId === w.id);
        wood.add(timber(w, bore?.bore, false));
        if (!bore) continue;
        for (const sign of [-1, 1]) {
          const ring = new T.Mesh(
            new T.TorusGeometry(bore.bore.diameterIn / 2, 0.05, 10, 64),
            new T.MeshBasicMaterial({
              color: bore.ok
                ? 0x16b78e
                : bore.radialGap < 0
                  ? 0xf26751
                  : 0xeea135,
            }),
          );
          ring.position.copy(bore.bore.center);
          ring.position[joist ? "x" : "y"] += sign * (w.thicknessIn / 2 + 0.01);
          if (joist) ring.rotation.y = Math.PI / 2;
          else ring.rotation.x = Math.PI / 2;
          rings.add(ring);
        }
      }
    }
  }
  function midpoint() {
    return r.A.model.centers.J.clone().lerp(r.B.model.centers.J, 0.5);
  }
  function tags() {
    clearTags();
    if (focus) {
      const side = focus,
        vent = r[side].model.pipe.vent;
      const plumb = vent.z.clone().setY(vent.a.y);
      const pickVent = () => pick(`${side}.vent`);
      const sign = side === "A" ? 1 : -1;
      add(vent.z, "Vent " + side + " · 72″", sign * 48, 30, pickVent);
      add(
        plumb.clone().lerp(vent.z, 0.38),
        "Plumb",
        -sign * 68,
        -22,
        pickVent,
        "warn",
      );
      add(
        vent.a.clone().lerp(vent.z, 0.51),
        "Pipe axis",
        sign * 62,
        -22,
        pickVent,
        "pass",
      );
      add(
        vent.a,
        plumb.distanceTo(vent.a).toFixed(4) + "″ off plumb",
        sign * 38,
        -32,
        pickVent,
      );
      return;
    }
    const conflict = r.main.gap < 0;
    for (const side of ["A", "B"] as const) {
      const extra = r[side].model.offset;
      if (extra && (mode === "detail" || mode === "main"))
        add(
          extra.middle.a.clone().lerp(extra.middle.z, 0.5),
          r.A.model.offset && r.B.model.offset
            ? side + " · two 45°"
            : "Two 45° bends",
          side === "A" ? -38 : 38,
          side === "A" ? 42 : -42,
          () => pick(`${side}.middle`),
          "pass",
        );
    }
    if (mode !== "A" && mode !== "B") {
      add(
        midpoint(),
        conflict
          ? "Wye overlap"
          : "Link · " + r.main.bridge.cut.toFixed(3) + "″",
        32,
        mode === "detail" ? 70 : 34,
        () => pick(conflict ? "A.J" : "bridge"),
        conflict ? "bad" : r.main.gap < 0.125 ? "warn" : "pass",
      );
    }
    for (const side of sides) {
      const m = r[side].model,
        a = side === "A";
      if (mode === "main" || mode === "detail") {
        add(m.centers.S, "Drop " + side, a ? -32 : 32, a ? -26 : 26, () =>
          pick(`${side}.drop`),
        );
        if (mode === "detail")
          add(
            m.centers.J,
            "Wye " + side,
            a ? -42 : 42,
            -46,
            () => pick(`${side}.J`),
            conflict ? "bad" : "",
          );
      } else if (mode === "both" || mode === "all" || mode === side) {
        add(m.pipe.stub.a, "Lav " + side, a ? 36 : -36, -28, () =>
          pick(`${side}.stub`),
        );
        add(
          new V().copy(m.bores[0].bore.center),
          side + " · X " + r[side].placement.x + "″",
          a ? 32 : -32,
          29,
          () => pick(`${side}.drop`),
          m.bores[0].ok ? "pass" : "warn",
        );
      }
    }
  }
  function highlight(active: PickId | null, pins: Pin[]) {
    pipes.traverse((obj) => {
      if (
        !(obj instanceof T.Mesh) ||
        !(obj.material instanceof T.MeshStandardMaterial)
      )
        return;
      const key = obj.userData.part as PickId;
      obj.material.color.copy(obj.userData.base);
      if (pins.some((p) => p.id === key))
        obj.material.color.lerp(new T.Color(0x2fc1a5), 0.85);
      else if (r.main.gap < 0 && key.endsWith(".J"))
        obj.material.color.lerp(new T.Color(0xf87751), 0.84);
      else if (active === key)
        obj.material.color.lerp(new T.Color(0x66bff4), 0.8);
      else if (key.endsWith(".turn1") || key.endsWith(".turn2"))
        obj.material.color.lerp(new T.Color(0x77cbc3), 0.7);
      else if (key === "bridge")
        obj.material.color.lerp(new T.Color(0xfac765), 0.92);
    });
    render();
  }
  function view(next: View, axis: Side | null = null) {
    focus = axis;
    mode = next;
    frame();
    tags();
    if (focus) {
      const v = r[focus].model.pipe.vent;
      move(
        v.a.clone().lerp(v.z, 0.46),
        new V(0, 0, focus === "A" ? -1 : 1),
        36,
        67,
      );
      return;
    }
    switch (mode) {
      case "both":
        move(new V(24, 9, 30), new V(0.93, 0.43, 0.8), 77, 71);
        break;
      case "main":
        move(new V(26, -5, 30), new V(0.1, -1, 0.41), 66, 56);
        break;
      case "detail":
        move(
          new V(r.B.model.offset ? 39 : 36, -5, 30),
          new V(0.1, -1, 0.29),
          42,
          42,
        );
        break;
      case "A":
        move(new V(17, 13, 14), new V(0.21, 0.06, -1), 42, 49);
        break;
      case "B":
        move(new V(23, 13, 46), new V(0.21, 0.06, 1), 42, 49);
        break;
      case "all":
        move(new V(25, 30, 30), new V(0.83, 0.29, 1), 76, 109);
        break;
    }
  }
  function load(next: Assembly, pins: Pin[]) {
    r = next;
    dispose(pipes);
    pipes = new T.Group();
    scene.add(pipes);
    for (const id of sides) {
      const b = r[id],
        first = r.main.first === id;
      const parts = [...b.tubes, first ? r.main.inlet : r.main.outlet];
      if (first && r.main.gap >= 0) parts.push(r.main.bridge);
      const p = plumbing(b.model, parts);
      p.traverse((o) => {
        if (!(o instanceof T.Mesh)) return;
        const old = o.userData.feature ?? o.userData.part;
        o.userData.part =
          old === "lead"
            ? "inlet"
            : old === "tail"
              ? first
                ? "bridge"
                : "outlet"
              : id + "." + old;
        o.userData.base = o.material.color.clone();
      });
      pipes.add(p);
    }
    highlight(null, pins);
    if (mode === "detail" || focus) view(mode, focus);
    else {
      frame();
      tags();
      render();
    }
  }
  return {
    view,
    load,
    zoom,
    showTags,
    highlight,
    focused: () => focus !== null,
    showWood(l: Layer) {
      layer = l;
      frame();
      render();
    },
  };
}

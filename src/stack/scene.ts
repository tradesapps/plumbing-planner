import * as T from "three";
import { Vector3 as V } from "three";
import { workbench, dispose } from "../wall/workbench";
import { timber } from "../wall/wood";
import { dimensions } from "./parts";
import { point } from "./section";
import { type Piece, type Trial, type Pin, pipe, names } from "./choices";
import { radius } from "./studs";

export type View = "orbit" | "front" | "close" | "full";
const Y = new V(0, 1, 0),
  X = new V(1, 0, 0);
const abs = 0x25323c,
  fitting = 0x313c45,
  rim = 0x414d53,
  teal = 0x29dfbb,
  gold = 0xffb62e;
const unit = (a: V, b: V) => b.clone().sub(a).normalize();
export function scene(host: HTMLElement, pick: (p: Piece) => void) {
  let parts = new T.Group();
  const stage = workbench(host, pick, () => [parts]);
  stage.renderer.domElement.setAttribute(
    "aria-label",
    "Rotate a washer, vanity and shared stack. Select a pipe to inspect or hold it.",
  );
  function draw(
    t: Trial,
    chosen: Piece,
    pin: Pin | undefined,
    wood: boolean,
    labels: boolean,
    extension?: (group: T.Group) => void,
  ) {
    dispose(parts);
    parts = new T.Group();
    stage.scene.add(parts);
    stage.clearTags();
    const { c, r } = t,
      { lower, upper, trap } = c.ports;
    const d = dimensions(c.parts.source);
    function add(
      geo: T.BufferGeometry,
      color: number,
      id?: Piece,
      ghost = false,
    ) {
      const mesh = new T.Mesh(
        geo,
        new T.MeshStandardMaterial({
          color,
          roughness: 0.39,
          metalness: 0.11,
          transparent: ghost,
          opacity: ghost ? 0.32 : 1,
          depthWrite: !ghost,
          side: T.DoubleSide,
        }),
      );
      mesh.castShadow = !ghost;
      mesh.receiveShadow = true;
      mesh.userData.part = id;
      parts.add(mesh);
      return mesh;
    }
    function tube(
      a: V,
      b: V,
      rad: number,
      color: number,
      id?: Piece,
      open = false,
      ghost = false,
    ) {
      const m = add(
        new T.CylinderGeometry(rad, rad, a.distanceTo(b), 48, 1, open),
        color,
        id,
        ghost,
      );
      m.position.copy(a).lerp(b, 0.5);
      m.quaternion.setFromUnitVectors(Y, unit(a, b));
    }
    function end(v: V, u: V, color: number, id?: Piece) {
      tube(v, point(v, u, -1.45), radius - 0.154, 0x0c1419, id, true);
      const face = add(
        new T.RingGeometry(radius - 0.154, radius, 56),
        color,
        id,
      );
      face.position.copy(v);
      face.quaternion.setFromUnitVectors(new V(0, 0, 1), u);
    }
    function curve(points: V[], id: Piece) {
      add(
        new T.TubeGeometry(new T.CatmullRomCurve3(points), 44, 1.22, 36),
        fitting,
        id,
      );
    }
    function hub(v: V, out: V, id: Piece) {
      tube(point(v, out, -0.43), point(v, out, d.socket), 1.44, fitting, id);
      for (const s of [-0.41, d.socket - 0.09])
        tube(point(v, out, s), point(v, out, s + 0.09), 1.477, rim, id);
    }
    function band(v: V, u: V, col: number, id?: Piece) {
      tube(point(v, u, -0.1), point(v, u, 0.1), radius + 0.026, col, id);
    }
    const vertical = (a: V, b: V, id: Piece) => tube(a, b, 1.23, fitting, id);
    for (const id of Object.keys(names) as Piece[]) {
      if (extension && id === "bottom") continue;
      const cut = pipe(c, r, id),
        u = unit(cut.a, cut.b);
      const mismatch = pin?.id === id && !t.matches;
      const color = mismatch
        ? 0xff8167
        : pin?.id === id
          ? gold
          : chosen === id
            ? teal
            : abs;
      tube(cut.a, cut.b, radius, color, id, true, mismatch);
      if (id === "vanity" || id === "top")
        end(cut.a, u.clone().negate(), color, id);
      if (id === "bottom" || id === "riser") end(cut.b, u, color, id);
      if (pin?.id === id || chosen === id) {
        for (const pt of [point(cut.a, u, 1), point(cut.b, u, -1)])
          band(pt, u, color, id);
      }
    }
    if (pin && !t.matches) {
      const { a, b } = pin.pipe;
      tube(a, b, radius + 0.03, gold, pin.id);
    }
    for (const [p, a, b, v, id] of [
      [lower, c.cuts.bottom.a, c.cuts.link.b, r.downstream.b, "downstream"],
      [upper, c.cuts.link.a, c.cuts.top.b, c.cuts.vanity.b, "vanity"],
    ] as const) {
      vertical(a, b, id);
      const out = unit(p, v);
      tube(p, v, 1.23, fitting, id);
      curve(
        [
          point(p, Y, -1.35),
          point(point(p, Y, -0.33), out, 0.42),
          point(p, out, 1.6),
        ],
        id,
      );
      hub(a, Y.clone().negate(), id);
      hub(b, Y, id);
      hub(v, out, id);
    }
    const u = c.axes.left,
      axis = unit(r.diagonal.a, r.diagonal.b),
      up = unit(r.riser.a, r.riser.b);
    vertical(r.upstream.b, r.downstream.a, "downstream");
    vertical(r.joint, r.diagonal.a, "diagonal");
    hub(r.upstream.b, u.clone().negate(), "upstream");
    hub(r.downstream.a, u, "downstream");
    hub(r.diagonal.a, axis, "diagonal");
    curve(
      [
        r.diagonal.b,
        point(r.elbow, axis, -0.4),
        point(r.elbow, up, 0.4),
        r.riser.a,
      ],
      "riser",
    );
    hub(r.diagonal.b, axis.clone().negate(), "diagonal");
    hub(r.riser.a, up, "riser");
    // Schematic trap shell, drawn to the nominal outlet stop and inlet offset.
    const inlet = point(trap, Y, d.trapOffset);
    const mouth = point(inlet, Y, 26);
    tube(inlet, mouth, radius, abs, "upstream", true);
    end(mouth, Y, abs, "upstream");
    curve(
      [
        inlet,
        point(trap, Y, -1.15),
        point(point(trap, X, 0.7), Y, -2.62),
        point(point(trap, X, 2), Y, -3.1),
        point(point(trap, X, 3.45), Y, -2.46),
        point(point(trap, X, 4.48), Y, -0.53),
        point(trap, u, 5.53),
        r.upstream.a,
      ],
      "upstream",
    );
    hub(inlet, Y, "upstream");
    hub(r.upstream.a, u, "upstream");
    for (const h of t.bores) {
      const color =
        h.status === "free"
          ? 0x63d6bf
          : h.status === "wood"
            ? 0xff6047
            : 0xffbf41;
      if (wood) {
        // Rotate the long local X axis to Y and the through-bore onto X.
        const id = "S" + h.i;
        const m = timber(
          {
            id,
            label: "Stud",
            kind: "stud",
            box: {
              min: { x: extension ? 1.5 : 0, y: -0.75, z: -2.75 },
              max: { x: 64, y: 0.75, z: 2.75 },
            },
            depthIn: 5.5,
            thicknessIn: 1.5,
            engineered: false,
            bearing: false,
          },
          {
            id: "hole" + id,
            memberId: id,
            memberKind: "stud",
            memberIndex: h.i,
            center: new V(h.center, 0, 0),
            axis: "x",
            diameterIn: h.diameter,
            status: "existing",
          },
          false,
        );
        m.rotation.z = Math.PI / 2;
        m.position.set(h.x, extension ? 32.75 : 32, 0);
        parts.add(m);
      }
      const a = h.i < 2 ? u : c.axes.right;
      for (const side of [-1, 1])
        band(
          point(new V(h.x, h.y, 0), a, side * 1.16),
          a,
          color,
          h.i === 0 ? "upstream" : h.i === 1 ? "downstream" : "vanity",
        );
    }
    const tag = (v: V, s: string, dx: number, dy: number, id: Piece) =>
      stage.add(
        v,
        s,
        dx,
        dy,
        () => pick(id),
        pin?.id === id ? "warn" : chosen === id ? "pass" : "",
      );
    tag(
      pin?.id === "link"
        ? pin.pipe.a.clone().lerp(pin.pipe.b, 0.5)
        : c.cuts.link.a.clone().lerp(c.cuts.link.b, 0.5),
      pin?.id === "link" ? "Held link" : "Stack link",
      43,
      32,
      "link",
    );
    tag(r.riser.b, "Cleanout", 35, -42, "riser");
    tag(point(trap, Y, 6), "Washer", 33, 47, "upstream");
    tag(
      c.cuts.vanity.b.clone().lerp(c.cuts.vanity.a, 0.5),
      "Vanity",
      20,
      -46,
      "vanity",
    );
    extension?.(parts);
    stage.showTags(labels);
    stage.renderer.shadowMap.needsUpdate = true;
  }
  function frame(view: View) {
    if (view === "close")
      stage.move(new V(23, 12, 0), new V(0.25, 0.23, 1), 42, 27);
    else if (view === "full")
      stage.move(new V(33, 31, 0), new V(0.28, 0.14, 1), 86, 90);
    else
      stage.move(
        new V(34, 15, 0),
        view === "front" ? new V(0, 0, 1) : new V(0.35, 0.22, 1),
        83,
        53,
      );
  }
  return { draw, frame, zoom: stage.zoom, move: stage.move, add: stage.add };
}

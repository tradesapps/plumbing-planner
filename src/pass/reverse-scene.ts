import * as T from "three";
import { Vector3 as V } from "three";
import { dispose, workbench } from "../wall/workbench";
import { timber } from "../wall/wood";
import { pipeMesh } from "./pipe-mesh";
import { tee } from "./vent";
import type { Riser } from "./riser";
import type { checkReverse } from "./reverse";
type Trial = ReturnType<typeof checkReverse>;
export type ReverseLens = "bay" | "bore" | "trap" | "far" | "plan" | "edge";
const at = (p: V, u: V, d: number) => p.clone().addScaledVector(u, d);
const neg = (v: V) => v.clone().negate();
const vertical = new V(0, 1, 0);

// Horizontal sections of the drill cylinder are ellipses. Shear the
// opening vertices through the board without moving its outside edges.
function panel(
  t: Trial,
  y: number,
  height: number,
  width: number,
  depth: number,
  right = width / 2,
  added?: { p: V; r: number },
) {
  const { h } = t;
  const q = t.entry === "angled" ? h.up : vertical;
  const ux = q.x / q.y,
    uz = q.z / q.y,
    angle = Math.atan2(-uz, ux);
  const radius = h.low.hole / 2;
  const outline = new T.Shape();
  outline.moveTo(-width / 2, 0);
  outline.lineTo(right, 0);
  outline.lineTo(right, -depth);
  outline.lineTo(-width / 2, -depth);
  outline.closePath();
  const bore = new T.Path();
  bore.absellipse(
    0,
    -h.bore.z,
    radius / q.y,
    radius,
    0,
    2 * Math.PI,
    false,
    angle,
  );
  outline.holes.push(bore);
  if (added) {
    const second = new T.Path();
    second.absarc(
      added.p.x - h.bore.x,
      -added.p.z,
      added.r,
      0,
      2 * Math.PI,
      false,
    );
    outline.holes.push(second);
  }
  const geo = new T.ExtrudeGeometry(outline, {
    bevelEnabled: false,
    depth: height,
    curveSegments: 48,
  });
  const p = geo.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(p.getX(i)) > radius / q.y + 1e-4) continue;
    const f = y + p.getZ(i) - h.bore.y;
    p.setXY(i, p.getX(i) + ux * f, p.getY(i) - uz * f);
  }
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}
export function reverseScene(
  el: HTMLElement,
  focus: (l: ReverseLens) => void,
  shared?: ReturnType<typeof workbench>,
) {
  let frame = new T.Group(),
    route = new T.Group(),
    key = "";
  const stage =
    shared ?? workbench<ReverseLens>(el, focus, () => [route, frame]);
  stage.renderer.domElement.setAttribute(
    "aria-label",
    "Orbit the shower branch. Select its trap, near turn, vent or main.",
  );
  const { hub, tube, mesh, elbow, fitting, abs, band, mint, gold, red } =
    pipeMesh(() => route);
  const grid = stage.scene.children.find((a) => a instanceof T.GridHelper);
  const draw = (
    t: Trial,
    lens: ReverseLens,
    wood: boolean,
    tags: boolean,
    move: boolean,
    rise?: Riser,
    plumbConflict = false,
    mainCuts?: { a: V; b: V }[],
    alternateStop?: V,
    added?: { p: V; r: number; section: boolean },
  ) => {
    const h = t.h,
      {
        q,
        r,
        low,
        settings,
        shower,
        first,
        second,
        middle,
        inlet,
        shoulder,
        tap,
        root,
        face,
        up,
        near,
        far,
        w,
        b,
        v,
        k,
        tip,
      } = h;
    const { section: p, main } = r,
      { width, joistDepth: depth } = p;
    const { bay, wall } = low;
    const hand = Math.sign(main.x - shower.x);
    const blue = 0x62bdf0,
      teal = 0x289b92;
    const target = near.clone().lerp(far, 0.5);
    const mid = new V(
      (shower.x + main.x) / 2,
      -4,
      (main.z + main.length - 6) / 2,
    );
    const tag = (
      p: V,
      text: string,
      x: number,
      y: number,
      l: ReverseLens,
      tone = "",
    ) => stage.add(p, text, x, y, () => focus(l), tone);
    const shape = JSON.stringify([
      p,
      r.extent,
      bay,
      wood,
      r.boresZ,
      added?.section,
    ]);
    if (key !== shape) {
      key = shape;
      dispose(frame);
      frame = new T.Group();
      stage.scene.add(frame);
      if (wood)
        for (const j of p.gates) {
          if (added?.section && j.x === 32) continue;
          const id = "joist" + j.index;
          const plank = timber(
            {
              id,
              kind: "joist",
              label: "Joist",
              box: {
                min: { x: j.x - width / 2, y: -depth, z: 0 },
                max: { x: j.x + width / 2, y: 0, z: r.extent },
              },
              depthIn: depth,
              thicknessIn: width,
              engineered: false,
              bearing: false,
            },
            {
              id: "hole" + id,
              memberKind: "joist",
              memberIndex: j.index,
              memberId: id,
              center: new V(j.x, -j.depth, r.boresZ),
              axis: "x",
              diameterIn: j.diameter,
              status: "existing",
            },
            false,
          );
          plank.userData.part = "bay";
          frame.add(plank);
        }
    }
    dispose(route);
    route = new T.Group();
    stage.scene.add(route);
    stage.clearTags();
    if (grid) {
      grid.position.set(mid.x, -depth - 4, mid.z);
      grid.scale.setScalar(2);
    }
    const box = (
      size: V,
      pos: V,
      color: number,
      id: ReverseLens,
      alpha = 1,
    ) => {
      const m = mesh(new T.BoxGeometry(size.x, size.y, size.z), color, id);
      m.position.copy(pos);
      if (alpha < 1) {
        m.material.transparent = true;
        m.material.opacity = alpha;
        m.material.depthWrite = false;
      }
      return m;
    };
    if (wood) {
      const cutaway = lens === "bore" || lens === "edge";
      const height = rise ? 27 : 16;
      if (!shared)
        for (const x of bay.studs) {
          if (Math.abs(x - shower.x) > 18) continue;
          box(
            new V(bay.studWidth, height, wall.face),
            new V(x, t.slab + height / 2, wall.face / 2),
            (t.stud < 0 && Math.abs(x - h.tip.x) < 2) ||
              (rise && rise.gap < 0 && Math.abs(x - rise.second.x) < 2)
              ? 0xbd6952
              : 0xce9e6d,
            "bore",
            cutaway ? 0.72 : 1,
          );
        }
      for (const [y, d, z, tint] of [
        [0, settings.deck, wall.face + 2, 0xbd8f64],
        [settings.deck, bay.plate, wall.face, 0xe3b688],
      ]) {
        const plate = mesh(
          panel(
            t,
            y,
            d,
            shared ? 36 : 48,
            z,
            shared ? bay.studs[bay.studs.length - 1] + 4 - h.bore.x : 24,
            added,
          ),
          tint,
          "bore",
        );
        plate.position.set(h.bore.x, y, 0);
        plate.material.transparent = true;
        plate.material.opacity = cutaway ? 0.46 : 0.84;
        plate.material.depthWrite = false;
      }
      if (shared || lens === "plan" || lens === "far")
        box(
          new V(width, depth, r.extent),
          new V(bay.far, -depth / 2, r.extent / 2),
          0xdab384,
          "bay",
        );
    }
    const rearZ = -t.behind;
    tube(
      new V(target.x - 13, -depth, rearZ),
      new V(target.x + 13, -depth, rearZ),
      0.065,
      t.rear < 0 ? red : gold,
      "bay",
      false,
    );
    if (settings.header)
      box(
        new V(32, depth, 1.5),
        new V(target.x, -depth / 2, -0.75),
        red,
        "bay",
        0.67,
      );
    else if (t.rear < 0)
      box(
        new V(28, depth, 0.15),
        new V(target.x, -depth / 2, rearZ),
        red,
        "bay",
        0.42,
      );
    // Plumb pair, upright trap turned toward the wall and reducing branch.
    const stop = settings.source === "print" ? 11 / 16 : 0.69,
      down = neg(vertical);
    if (h.mode !== "pair") {
      const end = plumbConflict ? shower.clone().setY(inlet.y) : inlet;
      tube(
        shower,
        end,
        1.1875,
        t.checks.shower && !plumbConflict ? gold : red,
        "trap",
      );
    } else {
      const firstStop = at(first, vertical, stop),
        a1 = at(first, middle, stop),
        a2 = at(second, middle, -stop),
        last = at(second, k, stop);
      tube(shower, firstStop, 1.1875, h.lip < 0 ? red : gold, "trap");
      elbow(firstStop, a1, down, middle, "trap", true);
      tube(a1, a2, 1.1875, band, "trap");
      elbow(a2, last, middle, k, "trap", true);
      tube(last, inlet, 1.1875, band, "trap");
    }
    const ring = mesh(
      new T.RingGeometry(settings.hole / 2, 2.65, 64),
      0xd6e3e7,
      "trap",
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(shower);
    const curve = new T.CatmullRomCurve3(
      [
        [0, 0],
        [0.5, 1.5],
        [2.25, h.body.B - 2.5],
        [4, 1.5],
        [4.5, 0],
        [4.65, -1.4],
        [5.5, -2.25],
        [h.reach, -2.5],
      ].map(([x, d]) => at(at(inlet, k, d), w, x)),
    );
    mesh(
      new T.TubeGeometry(curve, 64, h.body.radius, 40),
      t.checks.body ? fitting : red,
      "trap",
    );
    hub(inlet, neg(k), "trap");
    hub(shoulder, w, "trap");
    const tapStart = at(tap, w, -tee.inlet),
      tapEnd = at(tap, w, tee.outlet);
    tube(shoulder, tapStart, 1.1875, teal, "trap");
    tube(tapStart, tapEnd, 1.27, fitting, "bore");
    hub(tapStart, neg(w), "bore");
    hub(tapEnd, w, "bore");
    tube(tap, root, 1.04, fitting, "bore");
    tube(
      at(root, up, -0.32),
      face,
      1.25,
      t.checks.ventHub ? fitting : red,
      "bore",
    );
    tube(at(face, up, -0.09), face, 1.252, band, "bore");
    const ventOK =
      t.checks.stud &&
      t.checks.seat &&
      t.checks.bore &&
      t.checks.wall &&
      t.checks.edge &&
      t.checks.ventRise;
    tube(root, tip, 0.95, ventOK ? blue : red, "bore");
    if (rise) {
      const { e, first, second, seat, end, start } = rise;
      const turn = (p: V, d: V, next: V, len: number, street = false) =>
        elbow(at(p, d, -len), at(p, next, len), d, next, "bore", street, true);
      if (e.mid) {
        const street = e.name === "326-324";
        turn(first, up, e.mid, 0.5, street);
        tube(
          at(first, e.mid, 0.5),
          at(second, e.mid, -0.5),
          0.95,
          street ? fitting : blue,
          "bore",
        );
        turn(second, e.mid, vertical, 0.5);
      } else turn(first, up, vertical, e.lead);
      tube(seat, end, 0.95, rise.pass ? blue : red, "bore");
      if (!shared) tube(end, at(end, vertical, 0.01), 0.8, abs, "bore");
      if (!shared && !rise.held && rise.original - rise.cut > 0.03) {
        const ghost = start.h.tip;
        for (let d = rise.cut + 0.2; d < rise.original; d += 0.35)
          tube(
            at(root, up, d),
            at(root, up, Math.min(d + 0.18, rise.original)),
            0.06,
            gold,
            "bore",
            false,
          );
        tube(at(ghost, up, -0.04), ghost, 1, gold, "bore", false);
      }
      if (lens === "bore" || lens === "edge") {
        tag(
          seat,
          rise.gap < 0
            ? (-rise.gap).toFixed(3) + "″ short"
            : e.name.replace("-", " + "),
          32,
          -44,
          "edge",
          rise.gap < 0 ? "warn" : "pass",
        );
        tag(h.bore, "Plate", -34, 38, "bay");
        if (!shared && !rise.held && rise.original - rise.cut > 0.1)
          tag(start.h.tip, "Old end", -28, -38, "bore", "warn");
      }
    } else tube(tip, at(tip, up, 0.01), 0.8, abs, "bore");
    // Show both actual 304s, preserving the small yaw.
    const u1 = at(near, w, -3.25),
      u2 = at(near, b, 3.25),
      u3 = at(far, b, -3.25),
      u4 = at(far, v, 3.25);
    tube(tapEnd, u1, 1.1875, teal, "bay");
    elbow(u1, u2, w, b, "bay");
    tube(
      u2,
      u3,
      1.1875,
      t.rear < 0 || settings.header || !t.checks.turns ? red : gold,
      "bay",
    );
    elbow(u3, u4, b, v, "bay");
    const { feed, diagonal, upstream, downstream } = q.pipes;
    tube(u4, feed.b, 1.1875, t.checks.next ? teal : red, "far");
    elbow(feed.b, diagonal.a, v, q.b, "far");
    tube(
      diagonal.a,
      alternateStop ?? diagonal.b,
      1.1875,
      q.valid ? mint : red,
      "far",
    );
    for (const p of mainCuts ?? [upstream, downstream])
      tube(p.a, p.b, 1.75, abs, "far");
    if (!alternateStop) {
      tube(upstream.b, downstream.a, 1.805, fitting, "far");
      tube(q.join, diagonal.b, 1.25, fitting, "far");
      hub(upstream.b, neg(v), "far", true);
      hub(downstream.a, v, "far", true);
      hub(diagonal.b, neg(q.b), "far");
    }
    if (rise && (lens === "bore" || lens === "edge")) {
      /* tags above */
    } else if (lens === "bore") {
      tag(
        h.bore,
        t.entry === "angled" ? "Tilted hole" : "Vertical hole",
        33,
        -54,
        "bay",
        ventOK ? "pass" : "warn",
      );
      tag(
        face,
        h.ventTop.toFixed(3) + "″ to deck",
        -33,
        55,
        "bay",
        h.ventTop < 0 ? "warn" : "pass",
      );
      tag(tip, "Open end", -30, -38, "bay");
    } else if (lens === "trap") {
      tag(
        first,
        plumbConflict
          ? "Axes miss"
          : h.mode === "pair"
            ? "Two 326 bends"
            : h.mode === "pitched"
              ? "Pitch assumed"
              : "Tilted outlet",
        36,
        -36,
        "bay",
        "warn",
      );
      tag(shoulder, "Toward wall", 26, 46, "bay");
    } else if (lens === "far") {
      tag(q.join, "601 · main", 30, -40, "plan");
      tag(q.turn, "321 · 45°", -28, 46, "plan");
    } else {
      tag(
        target,
        settings.header ? "Header" : t.behindNeed.toFixed(2) + "″ behind",
        30,
        46,
        "bay",
        t.rear < 0 || settings.header ? "warn" : "pass",
      );
      tag(h.bore, "Vent opening", 25, -44, "bore", ventOK ? "pass" : "warn");
      tag(shower, "Shower", -27, -49, "trap");
      if (lens === "plan") tag(q.join, "Main tie-in", -26, 48, "far");
    }
    if (move) {
      if (lens === "bay")
        stage.move(
          new V(target.x, 1, 6),
          new V(-hand * 0.75, 0.56, -1),
          58,
          43,
        );
      if (rise && (lens === "bore" || lens === "edge")) {
        stage.move(
          h.bore.clone().lerp(rise.end, 0.47),
          lens === "edge"
            ? new V(hand * 1, 0.02, -0.13)
            : new V(hand * 0.23, 0.18, -1),
          lens === "edge" ? 19 : 29,
          33,
        );
      } else if (lens === "bore")
        stage.move(
          h.bore.clone().lerp(tip, 0.16),
          new V(hand * 0.32, 0.14, -1),
          31,
          27,
        );
      if (lens === "trap")
        stage.move(h.corner, new V(-hand, 0.45, 0.45), 24, 21);
      if (lens === "plan")
        stage.move(
          mid,
          new V(-hand, 2, 0.1),
          main.z + main.length + 48,
          Math.abs(main.x - shower.x) + 58,
        );
      if (lens === "far")
        stage.move(
          q.turn.clone().lerp(q.join, 0.5),
          new V(-hand * 0.65, 1, 0.5),
          q.L + 26,
          62,
        );
    }
    stage.renderer.shadowMap.needsUpdate = true;
    stage.showTags(tags);
  };
  return { draw, groups: () => [route, frame], zoom: stage.zoom };
}

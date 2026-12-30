import type { Duo } from "../triple/duo";
import type { Street } from "../triple/street";
import * as T from "three";
import { Vector3 as V } from "three";
import { timber } from "../wall/wood";
import { scene } from "../stack/scene";
import { point } from "../stack/section";
import { radius } from "../stack/studs";
export type PlacedElbows = {
  held?: boolean;
  check: { starts: V[]; ends: V[]; axes: V[]; centers: V[] };
  s: { turns: number[] };
};
import type { Result, Job, Hold } from "./join";
export type View = "room" | "bay" | "axis" | "plan";
const Y = new V(0, 1, 0),
  down = new V(0, -1, 0);
const gold = 0xffb83f,
  pipe = 0x23313a,
  working = 0x13c7aa,
  hub = 0x3d484f;
export function viewer(host: HTMLElement, focus: (v: View) => void) {
  const stage = scene(host, (id) => focus(id === "bottom" ? "bay" : "room"));
  host
    .querySelector("canvas")!
    .setAttribute(
      "aria-label",
      "Rotate the wall and floor section, or select a pipe to inspect the floor connection.",
    );
  function frame(v: View, mixed = false) {
    if (v === "bay" && mixed) {
      stage.move(new V(36, -4.75, 4.25), new V(1.5, 0.14, 0.42), 24, 22);
      return;
    }
    if (v === "bay")
      stage.move(new V(36, -4.6, 3.4), new V(0.92, 0.03, 1.28), 25, 22);
    else if (v === "axis") stage.move(new V(36, -3, 0), new V(0, 0, 1), 21, 26);
    else if (v === "plan")
      stage.move(new V(36, -6, 15), new V(0.01, -1, 0.05), 31, 48);
    else stage.move(new V(34, 10, 7), new V(0.5, 0.28, 1.22), 88, 72);
  }
  function draw(
    job: Job,
    k: Result,
    v: View,
    wood: boolean,
    tags: boolean,
    chosen: Hold["id"],
    option?: PlacedElbows,
    direct?: Street,
    pair?: Duo,
    emptyLabel?: string,
  ) {
    const f =
      pair && !pair.locked
        ? { ...k.f, axis: pair.axes[2], target: pair.end }
        : k.f;
    const pin = job.pin;
    const valid = emptyLabel
      ? false
      : pair
        ? !pair.locked
        : !!direct ||
          !!option ||
          k.status === "fits" ||
          k.status === "allowance";
    const wall = { ...k.t, matches: k.fixed };
    stage.draw(
      wall,
      chosen === "link" ? "link" : "bottom",
      pin?.id === "link" ? { id: "link", pipe: pin.cut } : undefined,
      wood,
      tags,
      (group) => {
        function board(kind: "plate" | "subfloor" | "joist", a: V, b: V) {
          const id = kind + "-" + a.x;
          const mesh = timber(
            {
              id,
              label: kind,
              kind,
              box: { min: a, max: b },
              depthIn: kind === "joist" ? 11.25 : b.z - a.z,
              thicknessIn: kind === "subfloor" ? 0.75 : 1.5,
              engineered: false,
              bearing: false,
            },
            kind === "joist"
              ? undefined
              : {
                  id: id + "-hole",
                  memberId: id,
                  memberKind: kind,
                  memberIndex: 0,
                  center: new V(f.deckCenter, a.y, 0),
                  axis: "y",
                  diameterIn: job.deck?.diameter ?? 2.625,
                  status: "existing",
                },
            false,
          );
          group.add(mesh);
        }
        if (wood) {
          board("plate", new V(-6, 0, -2.75), new V(74, 1.5, 2.75));
          board("subfloor", new V(-6, -0.75, -4), new V(74, 0, 4));
          for (const x of [12, 28, 44, 60]) {
            // Open the near face of the bay while inspecting the dropped elbows.
            if ((x === 44 && v === "room") || (x >= 44 && v === "bay"))
              continue;
            board(
              "joist",
              new V(x - 0.75, -12, -4),
              new V(x + 0.75, -0.75, 34),
            );
          }
        }
        const add = (geo: T.BufferGeometry, color: number) => {
          const m = new T.Mesh(
            geo,
            new T.MeshStandardMaterial({
              color,
              roughness: 0.34,
              metalness: 0.08,
              side: T.DoubleSide,
            }),
          );
          m.castShadow = m.receiveShadow = true;
          m.userData.part = "bottom";
          group.add(m);
          return m;
        };
        function cylinder(a: V, b: V, r: number, color: number, open = false) {
          const m = add(
            new T.CylinderGeometry(r, r, a.distanceTo(b), 48, 1, open),
            color,
          );
          m.position.copy(a).lerp(b, 0.5);
          m.quaternion.setFromUnitVectors(Y, b.clone().sub(a).normalize());
        }
        function socket(a: V, u: V, paint = hub) {
          cylinder(point(a, u, -0.38), point(a, u, 0.75), 1.44, paint);
          for (const t of [-0.38, 0.65])
            cylinder(point(a, u, t), point(a, u, t + 0.1), 1.475, 0x4b5961);
        }
        function elbow(
          center: V,
          start: V,
          end: V,
          from: V,
          to: V,
          spigot = false,
          blocked = false,
          outTip = false,
        ) {
          add(
            new T.TubeGeometry(
              new T.QuadraticBezierCurve3(
                spigot ? point(start, from, 0.75) : start,
                center,
                outTip ? point(end, to, -0.75) : end,
              ),
              36,
              1.24,
              40,
            ),
            blocked ? 0xe94c2f : spigot ? 0x138a7c : 0x35434d,
          );
          if (spigot)
            cylinder(start, point(start, from, 0.76), radius, 0x138a7c);
          else socket(start, from.clone().negate(), blocked ? 0xe94c2f : hub);
          if (outTip) cylinder(point(end, to, -0.76), end, radius, 0x138a7c);
          else socket(end, to, blocked ? 0xe94c2f : hub);
        }
        const paint = (id: Hold["id"]) =>
          pin?.id === id ? gold : id === chosen ? working : pipe;
        if (pair && !pair.locked) {
          const { starts, ends, centers, axes, r } = pair;
          cylinder(starts[0], ends[0], radius, pipe);
          elbow(
            centers[0],
            ends[0],
            starts[1],
            axes[0],
            axes[1],
            false,
            pair.deckGap < 0,
            !!r.a.tip,
          );
          if (!r.direct) cylinder(starts[1], ends[1], radius, working, true);
          elbow(centers[1], ends[1], starts[2], axes[1], axes[2], !!r.b.tip);
          cylinder(starts[2], ends[2], radius, pipe, true);
        } else if (direct) {
          const { starts, ends, axes, centers, screened } = direct.check;
          for (let i = 0; i <= 6; i++) {
            if (direct.plan.cuts[i] !== null)
              cylinder(
                starts[i],
                ends[i],
                radius,
                i > 0 && i < 6 ? working : pipe,
                true,
              );
            if (i < 6)
              elbow(
                centers[i],
                ends[i],
                starts[i + 1],
                axes[i],
                axes[i + 1],
                i === 1 || i === 2,
                i === 0 && !screened,
              );
          }
        } else if (option) {
          const { starts, ends, axes, centers } = option.check;
          for (let i = 0; i < starts.length; i++) {
            cylinder(
              starts[i],
              ends[i],
              radius,
              i === 0 && option.held
                ? gold
                : i > 0 && i < centers.length
                  ? working
                  : pipe,
              true,
            );
            if (i < centers.length)
              elbow(centers[i], ends[i], starts[i + 1], axes[i], axes[i + 1]);
          }
        } else if (valid) {
          cylinder(f.drop.a, f.drop.b, radius, paint("drop"));
          cylinder(f.link.a, f.link.b, radius, working);
          cylinder(f.outlet.a, f.outlet.b, radius, paint("outlet"), true);
          elbow(f.first, f.drop.b, f.link.a, down, f.middle);
          elbow(f.last, f.link.b, f.outlet.a, f.middle, f.axis);
        } else {
          // Do not render negative cuts, overlapping collars, or a false connection.
          cylinder(f.drop.a, new V(k.x, -0.75, 0), radius, pipe);
          cylinder(point(f.target, f.axis, -8), f.target, radius, pipe, true);
        }
        if (pin && !valid && pin.id !== "link")
          cylinder(pin.cut.a, pin.cut.b, radius + 0.01, gold);
        const ring = add(
          new T.RingGeometry(radius - 0.154, radius, 48),
          0x9bb2b7,
        );
        ring.position.copy(f.target);
        ring.quaternion.setFromUnitVectors(new V(0, 0, 1), f.axis);
        cylinder(
          point(f.target, f.axis, -0.45),
          point(f.target, f.axis, -0.17),
          radius + 0.015,
          pin?.id === "outlet" ? gold : 0x85eee2,
          true,
        );
        if (wood) {
          const hole = add(
            new T.RingGeometry(
              (job.deck?.diameter ?? 2.625) / 2,
              (job.deck?.diameter ?? 2.625) / 2 + 0.12,
              48,
            ),
            k.status === "wood"
              ? 0xff5544
              : k.status === "allowance"
                ? gold
                : working,
          );
          hole.rotation.x = Math.PI / 2;
          hole.position.set(f.deckCenter, -0.76, 0);
        }
      },
    );
    if (tags) {
      if (v === "room" || v === "plan")
        stage.add(
          f.target,
          pair?.shift
            ? "Shifted end"
            : pin?.id === "outlet"
              ? "Held outlet"
              : "Fixed end",
          40,
          -30,
          () => focus("bay"),
          pin?.id === "outlet" ? "warn" : "pass",
        );
      if (pair && !pair.locked) {
        stage.add(
          pair.centers[0],
          pair.deckGap < 0 ? "Deck conflict" : "Drop · " + pair.r.a.n,
          55,
          -54,
          () => focus("axis"),
          pair.deckGap < 0 ? "warn" : "pass",
        );
        stage.add(
          pair.centers[1],
          "Floor · " + pair.r.b.n,
          -52,
          48,
          () => focus("bay"),
          "pass",
        );
      } else if (direct) {
        const { centers, screened } = direct.check;
        stage.add(
          centers[1],
          "Two street elbows",
          -48,
          55,
          () => focus("bay"),
          "pass",
        );
        if (v === "bay" || v === "axis")
          stage.add(
            centers[0],
            screened ? "First hub" : "Deck conflict",
            80,
            -58,
            () => focus("axis"),
            "warn",
          );
      } else if (valid && (v !== "room" || host.clientWidth > 540))
        stage.add(
          option
            ? option.check.centers[1]
            : f.link.a.clone().lerp(f.link.b, 0.5),
          option ? option.s.turns.join("° · ") + "°" : "2 × 45°",
          -45,
          45,
          () => focus("bay"),
          "pass",
        );
      else if (!valid)
        stage.add(
          new V(k.x, -0.75, 0),
          emptyLabel ?? "No connection",
          -45,
          40,
          () => focus("bay"),
          "bad",
        );
    }
  }
  return { frame, draw, zoom: stage.zoom };
}

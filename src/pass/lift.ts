import { type Vector3 } from "three";
import {
  add,
  sub,
  div,
  mul,
  square,
  sqrt,
  real as R,
  bound,
  unit,
  one,
  type I,
} from "../bay/bounds";
import { faces } from "./fixed-posts";
import { pinFor, solvePin } from "./wye-pin";
import type { BranchStudy } from "./fixed-b";

export function liftStudy(s: BranchStudy) {
  const base = s.at(0, true, 0.25),
    f = base.t.q.row.fixed;
  const pin = pinFor(base);
  // Neither the angle test for the other hand nor its plan ratio
  // changes with the vertical seat. Confirm it for this fixture.
  const mirror = solvePin(s, pin, true);
  const u = pin.axis,
    third = pin.stop.clone().addScaledVector(u, -1.88);
  const tube = base.over.pipes[2];
  function sample(lift: number) {
    if (!(Math.abs(lift) <= 1 / 8)) throw Error("Outside riser cut study");
    const first = f.first.clone();
    first.y += lift;
    const d = third.clone().sub(first),
      span = d.dot(u) - d.clone().cross(u).length();
    const second = first.clone().addScaledVector(u, span);
    const out = third.clone().sub(second).normalize();
    const pitch = (12 * out.y) / Math.hypot(out.x, out.z);
    const k = out.z / out.x;
    const gap =
      (third.z + (tube.a.x - third.x) * k - tube.a.z) / Math.hypot(1, k) -
      2.1375;
    const vents = f.hits.flatMap((h) => faces(second, out, h.p, 1.5, 2.125));
    const wood = Math.min(...vents.map((v) => v.gap));
    const reserve = Math.min(...vents.map((v) => v.reserve));
    const length = second.distanceTo(third);
    return {
      lift,
      vertical: f.base.t.vertical + lift,
      cut: span - 2.26,
      first,
      second,
      third,
      out,
      pitch,
      gap,
      wood,
      reserve,
      short: Math.max(
        0,
        ((0.25 - pitch) * length * Math.hypot(out.x, out.z)) / 12,
      ),
    };
  }

  // Enclose the entire spacing solution at once instead of recomputing
  // the slope from a rounded cut. Pad frozen model coordinates.
  const pad = R(1e-10);
  const around = (q: number) => add(R(q), bound(-pad.hi, pad.hi));
  const vec = (p: Vector3) => [around(p.x), around(p.y), around(p.z)] as const;
  const U = vec(u),
    T = vec(third),
    F = vec(f.first),
    A = vec(tube.a),
    B = vec(tube.b);
  function reject(lift: I) {
    const D = [sub(T[0], F[0]), sub(T[1], add(F[1], lift)), sub(T[2], F[2])];
    const cross = (i: number, j: number) =>
      sub(mul(D[i], U[j]), mul(D[j], U[i]));
    const normal = sqrt(
      add(square(cross(0, 1)), add(square(cross(1, 2)), square(cross(2, 0)))),
    );
    const span = sub(
      D.reduce((p, v, i) => add(p, mul(v, U[i])), R(0)),
      normal,
    );
    const V = D.map((v, i) => sub(v, mul(span, U[i])));
    if (mul(V[1], R(48)).hi < sqrt(add(square(V[0]), square(V[2]))).lo)
      return "grade";
    const k = div(V[2], V[0]);
    const z = sub(add(T[2], mul(sub(A[0], T[0]), k)), A[2]);
    const scale = add(one, square(k));
    const x = sub(A[0], div(mul(z, k), scale));
    const y = add(T[1], mul(sub(x, T[0]), div(V[1], V[0])));
    // Require the foot to be interior to both finite pieces. Removing
    // two inches in X at either end more than covers both 1.13 takeoffs.
    if (
      x.lo > add(sub(T[0], V[0]), R(2)).hi &&
      x.hi < sub(T[0], R(2)).lo &&
      y.lo > A[1].hi &&
      y.hi < B[1].lo &&
      square(z).hi < mul(square(R(2.1375)), scale).lo
    )
      return "contact";
    return null;
  }
  function cover(limit = 2048) {
    if (!Number.isSafeInteger(limit) || limit < 0)
      throw Error("Check work cap");
    const todo = [bound(-unit / 8n, unit / 8n)];
    let checked = 0,
      open = 0,
      contact = 0,
      grade = 0;
    while (todo.length && checked < limit) {
      const box = todo.pop()!;
      checked++;
      const reason = reject(box);
      if (reason === "grade") grade++;
      else if (reason === "contact") contact++;
      else if (box.hi - box.lo <= 1n) open++;
      else {
        const m = (box.lo + box.hi) / 2n;
        todo.push(bound(box.lo, m), bound(m, box.hi));
      }
    }
    open += todo.length;
    return {
      checked,
      contact,
      grade,
      open,
      status: open ? "unfinished" : "excluded",
    };
  }
  return { sample, cover, mirror, tube };
}

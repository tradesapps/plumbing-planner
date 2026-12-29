import { Vector3 } from "three";
import { circleWindow } from "./aim";
import { intersect, seam } from "./fall-band";
import { coneCuts } from "./cone-window";
import { build, DEPTH } from "./model";
import type { Session } from "./session";
import {
  clamp,
  nearestAt,
  twoGeometry,
  type TwoGeometry,
  type TwoRequest,
} from "./two-cuts";
import type { Span } from "./segment";

const eps = 1e-9;
function witness(g: TwoGeometry) {
  const { A, B, U, V, x, q, c, sn, v } = g;
  const t = g.r.tolerance;
  // Required projection q·u = Dc + (|q-Dv|² + L² - t²)/(2L).
  // At each L the best D is clamp(x-cL). On either fixed-D piece the
  // unconstrained optimum is sqrt(|q-Dv|²-t²). On the interior it is
  // sqrt((|q-xv|²-t²)/(1-c²)). Include endpoints and both clamp joins.
  function radial(D: number) {
    const d = q.clone().addScaledVector(v, -D).length();
    return Math.sqrt(Math.max(0, (d - t) * (d + t)));
  }
  const choices = [
    U,
    V,
    (x - A) / c,
    (x - B) / c,
    radial(A),
    radial(B),
    radial(x) / sn,
  ];
  return choices
    .map((a) => {
      const L = clamp(a, U, V),
        D = clamp(x - c * L, A, B);
      const d = q.clone().addScaledVector(v, -D).length();
      const need = D * c + ((d - t) * (d + t) + L * L) / (2 * L);
      return { D, L, need };
    })
    .sort((a, b) => a.need - b.need)[0];
}

export function twoWindows(s: Session, point: number[], r: TwoRequest) {
  const g = twoGeometry(s, point, r);
  if (g.failure)
    return { turns: [] as Span[], common: null, failure: g.failure };
  const { D, L } = witness(g);
  const trial = g.withGap(D);
  const circle = circleWindow(
    (turn) =>
      build({
        ...trial.pose,
        turn,
        tail: g.domain.fixedCut ? s.pose.tail : L - g.f - DEPTH,
      }).point,
    new Vector3(...point),
    r.tolerance,
  );
  const turns = intersect(g.domain.turns, seam(circle?.spans ?? []));
  if (!turns.length) return { turns, common: null, failure: "position" };
  for (const turn of turns.flat()) {
    if (!g.fit(turn, D, L).inside)
      throw Error("Two-cut roll boundary failed replay.");
  }
  return {
    turns,
    common: { connector: D - 2 * g.f, outlet: L - g.f },
    failure: null,
  };
}

// For a fixed turn the distance ball cuts an ellipse in (D,L).
// Project it onto D by minimizing over L. Split where L = y-Dc
// crosses each end of the allowed outlet range.
function projected(g: TwoGeometry, turn: number) {
  const { s, A, B, U, V, q, v, c, r } = g;
  const u = build({ ...s.pose, turn }).axis,
    y = q.dot(u);
  const ranges: Span[] = [];
  function piece(lo: number, hi: number, origin: Vector3, direction: Vector3) {
    lo = Math.max(lo, A);
    hi = Math.min(hi, B);
    if (lo > hi + eps) return;
    const center = origin.dot(direction) / direction.lengthSq();
    const dist = origin.clone().addScaledVector(direction, -center).length();
    if (dist > r.tolerance + eps) return;
    const half =
      Math.sqrt(Math.max(0, (r.tolerance - dist) * (r.tolerance + dist))) /
      direction.length();
    const left = Math.max(lo, center - half),
      right = Math.min(hi, center + half);
    if (left <= right + eps)
      ranges.push([clamp(left, A, B), clamp(Math.max(left, right), A, B)]);
  }
  const start = (y - V) / c,
    end = (y - U) / c;
  piece(A, start, q.clone().addScaledVector(u, -V), v);
  piece(
    start,
    end,
    q.clone().addScaledVector(u, -y),
    v.clone().addScaledVector(u, -c),
  );
  piece(end, B, q.clone().addScaledVector(u, -U), v);
  if (!ranges.length) throw Error("No connector cut at this turn.");
  const low = ranges[0][0],
    high = ranges.at(-1)![1];
  for (const D of [low, high])
    if (!nearestAt(g, turn, D, D).inside)
      throw Error("Connector boundary failed replay.");
  return [low, high] as Span;
}
export function twoSlice(
  s: Session,
  point: number[],
  r: TwoRequest,
  turn: number,
  connector?: number,
  outlet?: number,
) {
  const { turns } = twoWindows(s, point, r);
  if (
    !Number.isFinite(turn) ||
    Math.abs(turn) > 180 ||
    !turns.some(([a, b]) => turn >= a - 1e-10 && turn <= b + 1e-10)
  )
    throw Error("Choose a turn in the joint range.");
  const g = twoGeometry(s, point, r);
  const [a, b] = projected(g, turn);
  const min = a - 2 * g.f,
    max = b - 2 * g.f;
  const cut = connector ?? nearestAt(g, turn).connector;
  if (!Number.isFinite(cut) || cut < min - eps || cut > max + eps)
    throw Error("Choose a connector in the conditional range.");
  const D = clamp(cut + 2 * g.f, a, b);
  const slice = coneCuts(g.withGap(D), point, r, turn, outlet);
  const fit = g.fit(turn, D, slice.fit.cut + g.f);
  if (!fit.inside) throw Error("The selected cuts failed replay.");
  return {
    connector: [min, max] as Span,
    outlet: [slice.min.cut, slice.max.cut] as Span,
    fit,
  };
}

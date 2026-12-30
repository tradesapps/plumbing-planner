import { ventAxis, validateTerminals, type Terminals } from "./terminal";
import { replay } from "../study/replay";
import { existing } from "../study/site";
import type { Assembly, DirectId, ExtraId, Side, Pin } from "./assembly";
type P = { x: number; y: number; z: number };
type Tube = { size: number; a: P; z: P };
type Ends = Record<DirectId, Tube> & Partial<Record<ExtraId, Tube>>;
type Trial = {
  A: { x: number; grade: number };
  B: { x: number; grade: number };
  bDiameter: number;
  aDiameter?: number;
  bores?: { A: number; B: number };
  cut?: number;
  offsetSide?: Side;
  dualCuts?: Record<Side, number>;
  vents?: Terminals;
};
const length = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const ids = ["stub", "arm", "vent", "wall", "drop", "branch"] as const;
const origin = { x: 0, y: -5, z: 30 },
  end = { x: 52, y: -5 - 52 / 48, z: 30 };
const main = (x: number) => ({ x, y: -5 - x / 48, z: 30 });
const toX = (p: P, d: number) => p.x + (d * 48) / Math.sqrt(2305);

// Replay the 15, 17 or 19 real cuts. Extend the main virtually only after
// verifying that each physical segment sits on the same directed axis.
// Test both orders by locating each reducing wye from its branch's stop.
export function verifyCuts(t: Trial, c: Ends, pins: Pin[] = []) {
  validateTerminals(t.vents);
  const errors: string[] = [];
  let residual = 0;
  function same(a: P, b: P, label: string) {
    const e = length(a, b);
    if (!(e < 1e-8)) errors.push(label);
    residual = Math.max(residual, e);
  }
  for (const key of ["inlet", "bridge", "outlet"] as const) {
    const p = c[key];
    same(p.a, main(p.a.x), key + " start");
    same(p.z, main(p.z.x), key + " end");
    if (p.size !== 3 || p.z.x <= p.a.x) errors.push(key + " main");
  }
  same(c.inlet.a, origin, "inlet anchor");
  same(c.outlet.z, end, "outlet anchor");
  for (const pin of pins) {
    const pinned = c[pin.id];
    if (!pinned) {
      errors.push("Missing pin");
      continue;
    }
    same(pinned.a, pin.a, pin.id + " held start");
    same(pinned.z, pin.z, pin.id + " held end");
    if (pinned.size !== pin.size) errors.push(pin.id + " pin size");
  }
  const joint = (p: Tube) =>
    p.z.x + ((p.z.x - p.a.x) * 4.625) / length(p.z, p.a);
  const ja = joint(c["A.branch"]),
    jb = joint(c["B.branch"]);
  const j0 = Math.min(ja, jb),
    j1 = Math.max(ja, jb);
  same(c.inlet.z, main(toX(main(j0), -4.125)), "first inlet");
  same(c.bridge.a, main(toX(main(j0), 0.875)), "first outlet");
  same(c.bridge.z, main(toX(main(j1), -4.125)), "second inlet");
  same(c.outlet.a, main(toX(main(j1), 0.875)), "second outlet");
  const gap = length(c.bridge.a, c.bridge.z) - 3;
  if (gap < 0) errors.push("bridge sockets");
  if (t.dualCuts && (t.cut !== undefined || t.offsetSide !== undefined))
    throw Error("Ambiguous offsets");
  const walls = (["A", "B"] as const).map((side) => {
    const shifted = side === "B";
    const cut = t.dualCuts
      ? t.dualCuts[side]
      : side === (t.offsetSide ?? "A")
        ? t.cut
        : undefined;
    const before = c[`${side}.before`],
      middle = c[`${side}.middle`];
    if (t.dualCuts && (!cut || !(cut >= 1.5 && cut <= (shifted ? 8 : 3.5))))
      throw Error("Invalid offset length");
    if (!!cut !== !!before || !!cut !== !!middle)
      throw Error("Wrong offset ends");
    if (middle && cut) {
      const len = length(middle.a, middle.z);
      if (Math.abs(len - cut) > 1e-9) errors.push("connector cut");
      if (
        Math.abs((middle.a.y - middle.z.y) / len - 1 / Math.sqrt(1025)) >
          1e-10 ||
        (shifted ? middle.z.x <= middle.a.x : middle.z.z <= middle.a.z)
      )
        errors.push("connector direction");
    }
    const p = t[side],
      j = shifted ? jb : ja;
    const lead = { size: 3, a: origin, z: main(toX(main(j), -4.125)) };
    const tail = { size: 3, a: main(toX(main(j), 0.875)), z: end };
    const route = { lead, tail } as Parameters<typeof replay>[1];
    for (const id of ids) route[id] = c[`${side}.${id}`];
    const check = replay(
      {
        ...existing,
        center: t.bores?.[side] ?? p.x,
        diameter: shifted ? t.bDiameter : (t.aDiameter ?? 2.625),
      },
      route,
      [],
      shifted ? { shift: 6, wallZ: 46 } : { shift: 0, wallZ: 14 },
      before && middle ? { before, middle } : undefined,
    );
    const { stub, arm, drop } = route;
    const axis = ventAxis(route.vent, t.vents?.[side]);
    if (
      axis.residual > 1e-9 ||
      (axis.required !== null && p.grade !== axis.required)
    )
      errors.push(side + " vent direction");
    residual = Math.max(residual, axis.residual);
    if (
      (stub.z.z - stub.a.z) * (shifted ? -1 : 1) <= 0 ||
      Math.abs(length(stub.a, stub.z) - 7.6875) > 1e-8
    )
      errors.push(side + " stub");
    const grade = (-12 * (arm.z.y - arm.a.y)) / (arm.z.x - arm.a.x);
    const x =
      drop.a.x +
      ((0.375 - drop.a.y) * (drop.z.x - drop.a.x)) / (drop.z.y - drop.a.y);
    if (!(
      p.grade >= 0.25 &&
      p.grade <= 0.5 &&
      Math.abs(grade - p.grade) < 1e-9 &&
      Math.abs(p.x - x) < 1e-8
    ))
      errors.push(side + " setting");
    residual = Math.max(residual, check.maxResidual);
    errors.push(...check.errors.map((e) => side + " " + e));
    return check;
  });
  return { ok: errors.length === 0, errors, residual, gap, walls };
}
export function checkAssembly(
  r: Assembly,
  pins: Pin[] = [],
  vents?: Terminals,
) {
  return verifyCuts(
    {
      vents,
      A: r.A.placement,
      B: r.B.placement,
      bDiameter: r.B.site.diameter,
      aDiameter: r.A.site.diameter,
      bores: { A: r.A.site.center, B: r.B.site.center },
      ...(r.A.model.offset && r.B.model.offset
        ? {
            dualCuts: {
              A: r.A.model.offset.middle.cut,
              B: r.B.model.offset.middle.cut,
            },
          }
        : {
            cut: r.A.model.offset?.middle.cut ?? r.B.model.offset?.middle.cut,
            offsetSide: r.B.model.offset ? "B" : "A",
          }),
    },
    r.cuts,
    pins,
  );
}

// A conservative necessary bound, independent of samples, even without
// the extra clearance. For a wall slope g=G/12 in [1/48,1/24] and
// midpoint X, W = (X-5.375g+u(1+g²))/(1+g/48) is the wye X.
// u²=256*2305/(2303+192g-2303g²) gives 15.9 < u < 16.1.
// Thus 15.6 < W-X < 16.1 for the entire [19,33] station domain.
// At Y=.375 the plate bore (at most Ø2.625) alone
// limits X to ±.125 at most, even with no requested allowance.
export function fixedBound(a: number, b: number) {
  if (![a, b].every((x) => Number.isInteger(x) && x >= 20 && x <= 32))
    throw Error("Use integer bore centers on the trial walls");
  const upperQuarters = 4 * Math.abs(a - b) + 3;
  return {
    upperAlongMain: (upperQuarters * Math.sqrt(2305)) / 192,
    required: 8,
    excluded: upperQuarters ** 2 * 2305 < (192 * 8) ** 2,
  };
}

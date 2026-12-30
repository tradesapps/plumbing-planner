import { Vector3 } from "three";
import {
  layouts,
  choices,
  holds,
  pin,
  survivors,
  type Layout,
  type Placement,
  type Pin,
  type TubeId,
  type Assembly,
} from "./assembly";
import { checkAssembly } from "./verify";

export type Selection = {
  site: Layout;
  A: Placement;
  B: Placement;
  pins: Pin[];
};
const match = (r: Placement, s: Placement) =>
  r.x === s.x && r.grade === s.grade;
export function openPlan(
  site: Layout,
  pins: Pin[] = [],
  selection?: Pick<Selection, "A" | "B">,
  cut = 0,
) {
  if (!Object.hasOwn(layouts, site))
    throw Error("Choose one of the four trials.");
  const batch = choices(site, cut),
    rows = survivors(batch.rows, pins);
  const chosen = selection
    ? rows.find(
        (r) =>
          match(r.A.placement, selection.A) &&
          match(r.B.placement, selection.B),
      )
    : rows[0];
  if (!chosen)
    throw Error(
      "The listed settings would move a held cut. Release it explicitly or keep the current site.",
    );
  const verified = rows.filter((r) => r.status === "fit");
  const near = rows.filter((r) => r.status === "reserve");
  for (const r of [...verified, ...near]) {
    const replay = checkAssembly(r, pins);
    if (
      r.status === "fit" ? !replay.ok : replay.errors.join() !== "B allowance"
    )
      throw Error("Conflicting cut replay. Stop here.");
  }
  return { site, cut, pins, batch, rows, chosen, verified, near };
}
export type Plan = ReturnType<typeof openPlan>;
export function selectRow(p: Plan, row: Assembly): Plan {
  if (!p.rows.includes(row) || !holds(row, p.pins))
    throw Error("Route outside current trial.");
  return { ...p, chosen: row };
}
export function changePin(p: Plan, id: TubeId) {
  const r = p.chosen;
  const pins = p.pins.some((q) => q.id === id)
    ? p.pins.filter((q) => q.id !== id)
    : [...p.pins, pin(r, id)];
  return openPlan(p.site, pins, { A: r.A.placement, B: r.B.placement }, p.cut);
}
export function pack(p: Plan) {
  const r = p.chosen;
  return {
    schema: "reach-pair-1",
    units: "in",
    site: p.site,
    cut: p.cut,
    A: r.A.placement,
    B: r.B.placement,
    pins: p.pins,
    status: r.status,
    cuts:
      r.status === "fit" || r.status === "reserve"
        ? Object.fromEntries(
            Object.entries(r.cuts).map(([id, { a, z, size }]) => [
              id,
              { a, z, size },
            ]),
          )
        : null,
    limits:
      "Two opposed post-trap lavatory stubs, synthetic wall openings. No installation or structural approval.",
  };
}
export function unpack(v: ReturnType<typeof pack>) {
  if (
    !v ||
    v.schema !== "reach-pair-1" ||
    v.units !== "in" ||
    !v.A ||
    !v.B ||
    !Array.isArray(v.pins) ||
    v.pins.length > 17
  )
    throw Error("Expected a Reach pair trial.");
  const pins = v.pins.map((q) => {
    const point = (a: Pin["a"]) => {
      if (!a || ![a.x, a.y, a.z].every(Number.isFinite))
        throw Error("Invalid pin.");
      return new Vector3(a.x, a.y, a.z);
    };
    return { id: q.id, size: q.size, a: point(q.a), z: point(q.z) };
  });
  if (new Set(pins.map((q) => q.id)).size !== pins.length)
    throw Error("Duplicate pin.");
  const p = openPlan(v.site, pins, v, v.cut);
  const r = p.chosen;
  if (v.status !== r.status) throw Error("The saved verdict does not match.");
  const ready = r.status === "fit" || r.status === "reserve";
  if (ready) {
    if (
      !v.cuts ||
      Object.keys(v.cuts).length !== Object.keys(r.cuts).length ||
      !holds(
        r,
        Object.entries(v.cuts).map(([id, c]) => ({
          id: id as TubeId,
          size: c.size,
          a: c.a,
          z: c.z,
        })),
      )
    )
      throw Error("The stored ends have changed.");
  } else if (v.cuts !== null) throw Error("A rejected pair has no cut list.");
  return p;
}

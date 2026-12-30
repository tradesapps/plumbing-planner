import { Vector3 as V } from "three";
import rows from "../stack/bim.json";
import type { Tandem } from "./tandem";

const table = rows["601"].row;
const drawing = { A: 5, B: 13 / 16, C: 4 + 21 / 32 };
const along = (a: V, v: V, d: number) => a.clone().addScaledVector(v, d);
const cut = (a: V, b: V) => ({ a, b, length: a.distanceTo(b) });

// Compare only the two junctions and their adjacent pieces. The B
// receiving line is fixed by its turn. Do not move the feed or
// substitute a cut into a caller's assembly.
export function wyeSource(q: Tandem, tail: number) {
  if (
    q.b < 132 ||
    q.b > 134 ||
    !Number.isFinite(tail) ||
    tail < 0 ||
    tail > 0.25
  )
    throw Error("Check tight main");
  const { A, B } = q;
  const axis = B.v;
  const full = A.pipes.downstream.b;
  const feed = B.pipes.feed;
  const original = B.pipes.diagonal;
  function model(up: typeof drawing, down: typeof drawing) {
    const ja = along(full, axis, -1.5 - tail - down.B);
    const jb = B.join;
    const ta = along(ja, A.b, -A.L);
    const tb = B.turn;
    const diagA = cut(along(ta, A.b, 1.5), along(ja, A.b, -down.C));
    const diagB = cut(along(tb, B.b, 1.5), along(jb, B.b, -up.C));
    const feedA = cut(A.pipes.feed.a, along(ta, axis, -1.5));
    const main = [
      cut(B.pipes.upstream.a, along(jb, axis, up.B - up.A)),
      cut(along(jb, axis, up.B), along(ja, axis, down.B - down.A)),
      cut(along(ja, axis, down.B), full),
    ];
    const span = ja.distanceTo(jb);
    if (
      ja.distanceTo(along(jb, axis, span)) > 1e-8 ||
      feedA.b.distanceTo(along(feedA.a, axis, feedA.length)) > 1e-8 ||
      diagB.a.distanceTo(original.a) > 1e-8 ||
      main.some((p) => p.b.distanceTo(along(p.a, axis, p.length)) > 1e-8) ||
      Math.abs(main[2].length - 1.5 - tail) > 1e-8
    )
      throw Error("Check connection axes");
    const gap = main[1].length - 3;
    const R = 2.25;
    const tight = Math.min(
      gap,
      (A.L - B.L) * Math.SQRT1_2 - 2 * R,
      span * Math.SQRT1_2 - 2 * R,
      span - (down.A - down.B + 1.5) - R,
      (span - up.B - 1.5 - R) * Math.SQRT1_2 - R,
    );
    return {
      ja,
      jb,
      ta,
      tb,
      main,
      feedA,
      feedB: feed,
      diagA,
      diagB,
      gap,
      tight,
      margin: tight - 0.25,
      heldError: diagB.b.distanceTo(original.b),
      station: ja.z - B.pipes.upstream.a.z,
    };
  }
  const lookup = model(table, table);
  const print = model(drawing, drawing);
  const changeAOnly = model(table, drawing);
  if (
    Math.abs(changeAOnly.gap - lookup.gap) > 1e-8 ||
    Math.abs(print.gap - lookup.gap - (table.B - drawing.B)) > 1e-8
  )
    throw Error("Check stop changes");
  return {
    lookup,
    print,
    changeAOnly,
    tail,
    b: q.b,
    original,
    cutChange: print.diagB.length - lookup.diagB.length,
    // Largest allowable downstream setback at the *first* wye for
    // the two flat faces to retain the stated separation.
    setbackLimit: table.B + lookup.gap - 0.25,
  };
}
export function sourcePanel(v: ReturnType<typeof wyeSource>, recut: boolean) {
  const n = (x: number) => +x.toFixed(6) + "″";
  const note = (m: typeof v.print) =>
    m.gap < 0
      ? n(-m.gap) + " seats short"
      : m.margin < 0
        ? n(-m.margin) + " reserve short"
        : n(m.margin) + " above reserve";
  return `<p>Tail ${n(1.5 + v.tail)} · same B feed. The 3D view keeps the Revit dimensions.</p>
 <p><b>Revit 601</b> · ${note(v.lookup)}</p>
 <p><b>Printed 601</b> · ${recut ? note(v.print) : "blocked by the B diagonal pin"}</p>
 <p>${recut ? `B diagonal ${n(v.lookup.diagB.length)} → ${n(v.print.diagB.length)}. A feed changes by ${n(v.print.feedA.length - v.lookup.feedA.length)}.` : `The printed branch stop misses the fixed end by ${n(v.print.heldError)}. No joint play assumed.`}</p>
 <p>To keep ¼″ between faces the first wye’s downstream setback may be at most ${n(v.setbackLimit)}. Revit gives 0.88″ and print gives 0.8125″. Changing the second wye alone leaves this gap unchanged.</p>
 <p>Main comparison only. Actual profiles and dimensions need confirmation. No change to export.</p>`;
}

import {
  add,
  sub,
  div,
  mul,
  real,
  square,
  sqrt,
  one,
  unit,
  bound,
  higher,
  type I,
} from "../bay/bounds";
import { PIPE_OD } from "../data/fittings";
import { exact, type Receiver, type Allow } from "./receiver";
export type Dimensions = "print" | "table";
const min = (v: I) => Number(v.lo) / Number(unit);
const positive = (v: I) => bound(higher(v.lo, 0n), higher(v.hi, 0n));
const slack = (diameter: number) =>
  div(sub(real(diameter), real(PIPE_OD[2])), real(2));
export function parts(which: Dimensions) {
  // 324 hub × hub gives the least inlet setback in the permitted
  // 319/320/321/323/324/326/300/304 group, hub first.
  return which === "print"
    ? { firstFace: 1.25, wyeC: 4 + 21 / 32 }
    : { firstFace: 1.44, wyeC: 4.63 };
}
// Use depth − g * downstream movement. The main keeps this value
// constant. Every uncapped intermediate leg costs at least zero.
// Require the selected horizontal bores in order and plain pipe all
// the way from the last wood face to an inlet hub outside the wood.
export function fallBudget(
  r: Receiver,
  start: number,
  finish: number,
  source: Dimensions,
  a: Allow = exact,
) {
  const { section: p, main: m } = r;
  const before = p.gates[start],
    after = p.gates[finish];
  if (!(
    before &&
    after &&
    start <= finish &&
    p.grade > 0 &&
    p.grade <= 1 &&
    p.width > 0 &&
    a.centerError >= 0 &&
    a.mainError >= 0 &&
    a.extra === 0
  ))
    throw Error("Use a forward crossing, an actual bore and the pipe OD.");
  const g = div(real(p.grade), real(12));
  const w = real(p.width);
  const inlet = slack(before.diameter),
    exit = slack(after.diameter);
  if (p.gates.slice(start, finish + 1).some((h) => slack(h.diameter).lo < 0n))
    return null;
  const along = mul(real(m.sign), sub(real(m.z), real(r.boresZ)));
  const dx = sub(real(after.x), real(before.x));
  const across = add(sqrt(square(dx)), w);
  // The entry center can be above nominal, and the final exit can
  // be farther downstream. The independent allowances favor the pipe.
  const toMain = add(
    sub(real(before.depth), inlet),
    mul(g, add(across, sub(along, exit))),
  );
  const bare = sub(toMain, add(real(m.depth), real(a.shift)));
  const uncertainty = add(real(a.centerError), real(a.mainError));
  // The two center points through the last bore are within one slack
  // radius at each face. Downstream travel per true inch is <= 2r/w.
  const drift = div(add(exit, exit), w);
  const { firstFace, wyeC } = parts(source);
  const sine = div(g, sqrt(add(one, square(g))));
  const cosine = div(one, sqrt(add(one, square(g))));
  // Every axis has downward component >= sine. In the wye the branch
  // unit vector b satisfies b_down*sine+b_forward*cosine=cos(45°).
  const forward = div(sub(sqrt(real(0.5)), square(sine)), cosine);
  const wye = mul(real(wyeC), positive(sub(sine, mul(g, forward))));
  const first = mul(real(firstFace), positive(sub(sine, mul(g, drift))));
  const raw = add(bare, add(first, wye));
  return {
    source,
    start: before.index,
    end: after.index,
    across: min(across),
    bare: min(bare),
    first: min(first),
    wye: min(wye),
    raw: min(raw),
    withoutFittings: min(sub(bare, uncertainty)),
    withFittings: min(sub(raw, uncertainty)),
    shiftEach: min(div(positive(raw), real(2))),
  };
}

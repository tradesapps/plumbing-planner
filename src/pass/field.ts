import {
  add,
  sub,
  mul,
  div,
  real,
  sqrt,
  square,
  unit,
  higher,
  bound,
  type I,
} from "../bay/bounds";
import { receiver, exact, type Receiver, type Allow } from "./receiver";
import { first, check } from "./check";
import { PIPE_OD } from "../data/fittings";

const abs = (x: I) => sqrt(square(x));
const positive = (x: I) => bound(higher(0n, x.lo), higher(0n, x.hi));
const lower = (x: I) => Number(x.lo) / Number(unit);

// A station is a distance downstream measured in plan. Returning a
// nonpositive bound does not mean the branch can actually reach it.
export function station(r: Receiver, i: number, t: number, a: Allow = exact) {
  const { section, main: m } = r;
  const gate = section.gates[i];
  if (
    !gate ||
    !(
      t >= 0 &&
      t <= m.length &&
      a.centerError >= 0 &&
      a.mainError >= 0 &&
      a.extra >= 0
    )
  )
    throw Error("Invalid joist, station or height uncertainty");
  const g = div(real(section.grade), real(12));
  const slack = div(
    sub(real(gate.diameter), add(real(PIPE_OD[2]), real(a.extra))),
    real(2),
  );
  const x = abs(sub(real(gate.x), real(m.x)));
  const z = abs(sub(add(real(m.z), real(m.sign * t)), real(r.boresZ)));
  const span = sqrt(add(square(x), square(z)));
  const possible = add(
    add(sub(real(m.depth), real(gate.depth)), mul(g, real(t))),
    add(real(a.shift), add(real(a.centerError), real(a.mainError))),
  );
  const allowance = mul(positive(slack), sqrt(add(real(1), square(g))));
  const maxFall = add(possible, allowance);
  const demand = mul(g, span);
  const point = sub(demand, maxFall);

  // Enter at the shallowest permitted center depth. Cross the entire
  // thickness, then aim directly from the closest possible exit towards
  // the main. Even different favorable shifts at entry and exit are allowed.
  const w = real(section.width);
  const exitX = positive(sub(x, mul(w, real(0.5))));
  const exitZ = positive(sub(z, positive(slack)));
  const faceSpan = add(w, sqrt(add(square(exitX), square(exitZ))));
  const face = sub(mul(g, faceSpan), add(possible, positive(slack)));
  const meetsFarFace = x.lo >= mul(w, real(0.5)).hi;
  return {
    tooSmall: slack.hi < 0n,
    gap: lower(point),
    run: lower(span),
    need: lower(demand),
    available: Number(maxFall.hi) / Number(unit),
    through: meetsFarFace ? lower(face) : null,
    faceRun: meetsFarFace ? lower(faceSpan) : null,
    meanGrade:
      span.lo > 0n ? (Number(maxFall.hi) / Number(span.lo)) * 12 : null,
    mainDepth: m.depth + (t * section.grade) / 12 + a.shift,
    distance: t,
    mainZ: m.z + m.sign * t,
  };
}

export function field(
  r: Receiver,
  selected: number,
  t: number,
  a: Allow = exact,
) {
  const multi = check(r.section, {
    ...first,
    grade: r.section.grade,
    uncertainty: a.centerError,
    extra: a.extra,
  });
  const ends = receiver(r, a);
  const at = station(r, selected, t, a);
  const limit = station(r, selected, r.main.length, a);
  const entered = station(r, selected, r.main.length, exact);
  const rows = r.section.gates.map((h, i) => ({
    index: h.index,
    ...station(r, i, r.main.length, a),
  }));
  return { multi, ends, at, limit, entered, rows };
}

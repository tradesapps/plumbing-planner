import {
  add,
  sub,
  div,
  mul,
  sqrt,
  square,
  real as R,
  one,
  two,
  bound,
  unit,
  type I,
} from "../bay/bounds";
import { pinFor } from "./wye-pin";
import { tailBlock } from "./tail-block";
import type { BranchStudy } from "./fixed-b";

// Each part faces the 601 at its downstream end. Direct seating is
// possible only with unlike ports. Hub-hub has two fully seated ends.
// One elbow per turn, with no coupler, reducer or change of pipe size.
type End = { spigot: boolean; length: number };
const hub = (length: number) => ({ length, spigot: false });
const spigot = (length: number) => ({ length, spigot: true });
const parts = [
  { key: "321", angle: 45, end: hub(1.13), lead: hub(1.13) },
  { key: "323", angle: 45, end: spigot(1.88), lead: hub(1.13) },
  { key: "323 reversed", angle: 45, end: hub(1.13), lead: spigot(1.88) },
  { key: "324", angle: 22.5, end: hub(0.5), lead: hub(0.5) },
  { key: "326", angle: 22.5, end: spigot(1.25), lead: hub(0.5) },
  { key: "326 reversed", angle: 22.5, end: hub(0.5), lead: spigot(1.25) },
];
function seat(a: End, b: End) {
  if (a.spigot && b.spigot) return null;
  return add(
    add(R(a.length), R(b.length)),
    a.spigot || b.spigot ? R(0) : mul(two, R(0.687)),
  );
}
const smallest = (v: I[]) =>
  v.reduce((a, b) => ({
    lo: a.lo < b.lo ? a.lo : b.lo,
    hi: a.hi < b.hi ? a.hi : b.hi,
  }));
const next = (a: End) =>
  smallest(parts.map((p) => seat(a, p.end)).filter((q): q is I => !!q));
const low = (q: I) => Number(q.lo) / Number(unit);
const high = (q: I) => Number(q.hi) / Number(unit);
const padded = (n: number) => add(R(n), bound(-R(1e-10).hi, R(1e-10).hi));
export function orderBlock(
  s: BranchStudy,
  rotated: boolean,
  radius = 1.25,
  allGrades = false,
) {
  const replay = s.at(0, true, rotated ? 0.257 : 0.25);
  const w = pinFor(replay),
    tail = tailBlock(s, rotated, allGrades ? 96 : 4, radius, allGrades);
  const c = sqrt(R(0.5)),
    cos22 = sqrt(div(add(one, c), two)),
    sin22 = sqrt(div(sub(one, c), two));
  const room = R(0.1125),
    width = R(1.5),
    sx = R(27.25);
  const bottom = sub(padded(tail.last.y), room);
  const available = sub(padded(w.stop.y), bottom);
  const spacing = smallest(parts.map((p) => next(p.lead)));
  const choices = parts.map((p) => {
    const setback = seat(hub(0), p.end)!;
    const drop = mul(c, setback);
    const extra = p.angle === 22.5 ? mul(sin22, next(p.lead)) : R(0);
    const need = add(drop, extra);
    return {
      name: p.key,
      angle: p.angle,
      setback: low(setback),
      minRise: low(need),
      shortfall: low(sub(need, available)),
      blocked: need.lo > available.hi,
    };
  });
  // The 45° wye cannot itself cross the hole at the requested pitch.
  // A single 22.5° turn still requires >=22.5° from horizontal.
  // A second turn needs seated separation, even if a street is reversed.
  const tilt = div(mul(two, room), width);
  const noStraight = tilt.hi < one.lo;
  const smallNeedsAnother = tilt.hi < div(sin22, cos22).lo;
  const onlyStreet = choices.every((q) =>
    q.name === "323" ? !q.blocked : q.blocked,
  );

  // From the first seated street 45, reach a second virtual corner
  // before the last bore. Permit the largest possible intrusion by a
  // trial ball in a 2.125 hole. No monotone X assumption.
  const cap = sqrt(sub(square(R(radius)), square(R(1.0625))));
  const right = add(R(28), cap);
  const space = sub(padded(tail.corner.x), right);
  const rise = sub(padded(tail.corner.y), bottom);
  const step = next(parts[1].lead);
  const vertical = div(sub(rise, div(sub(right, sx), R(48))), step);
  const ax = padded(w.axis.x),
    az = padded(w.axis.z);
  if (!(
    vertical.lo > 0n &&
    vertical.hi < R(0.1).lo &&
    ax.lo > 0n &&
    az.hi < 0n &&
    rise.lo > 0n &&
    space.lo > 0n
  ))
    throw Error("Outside terminal study");
  // Dot product with the branch is cos(45). For vertical component
  // s the remaining plan vector is sqrt(2)*[(1-s)p ± sqrt(2s(1-s)) rot(p)].
  // Here p is the unnormalised horizontal projection of the branch.
  // The radical increases for s below one half.
  const b = mul(sqrt(two), sqrt(mul(two, mul(vertical, sub(one, vertical)))));
  const back = mul(sqrt(two), mul(az, sub(one, vertical)));
  const forbiddenDepth = sub(padded(tail.corner.z), mul(step, back));
  const wrongHand = forbiddenDepth.lo > sub(R(3.5), R(radius)).hi;
  const positive = add(back, mul(b, ax));
  const negative = mul(sqrt(two), az);
  const zLimit =
    positive.hi > -negative.lo ? bound(positive.hi) : bound(-negative.lo);
  const lateral = sqrt(add(square(zLimit), square(vertical)));
  const xMin = sqrt(sub(one, square(lateral)));
  const xPositive = mul(ax, sub(one, vertical)).lo > 0n;
  // Cauchy on the transverse components. If even this lower dot
  // bound exceeds cos(22.5), no stocked elbow turns into the bore.
  const dot = div(sub(xMin, mul(lateral, tilt)), sqrt(add(one, square(tilt))));
  const twoBlocked = dot.lo > cos22.hi;
  // A further leg cannot reverse X at this bearing (at most 45°).
  // Its corners differ in depth by at most the width less two ball radii.
  const forward = xMin.lo > c.hi;
  const widthInDepth = sub(R(3.5), mul(two, R(radius)));
  const secondX = sqrt(
    sub(square(spacing), add(square(widthInDepth), square(rise))),
  );
  const required = add(mul(step, xMin), secondX);
  // A second, independent bound uses the chord between the seated
  // street and the third corner. A short pair can only turn 22.5°.
  const chord2 = smallest(
    parts.map((middle) => {
      const d = seat(parts[1].lead, middle.end)!;
      const e = next(middle.lead);
      return add(
        add(square(d), square(e)),
        mul(mul(two, mul(d, e)), middle.angle === 45 ? c : cos22),
      );
    }),
  );
  const zSpan = sub(padded(tail.corner.z), R(radius));
  if (zSpan.lo <= 0n || padded(tail.corner.z).lo < R(1.75).hi)
    throw Error("Check chord depth");
  const chordX = sqrt(sub(chord2, add(square(zSpan), square(rise))));
  const manyBlocked =
    forward && (required.lo > space.hi || chordX.lo > space.hi);
  const all =
    noStraight &&
    smallNeedsAnother &&
    onlyStreet &&
    wrongHand &&
    xPositive &&
    twoBlocked &&
    manyBlocked &&
    tail.status === "excluded";
  const pass = replay.status === "conditional";
  if (all && pass) throw Error("Exclusion contradicts witness");
  return {
    status: pass
      ? ("found" as const)
      : all
        ? ("excluded" as const)
        : ("unfinished" as const),
    radius,
    maxGrade: tail.maxGrade,
    checked: tail.checked,
    choices,
    available: high(available),
    spacing: low(spacing),
    step: low(step),
    vertical: high(vertical),
    wrongHand,
    depth: low(forbiddenDepth),
    xMin: low(xMin),
    dot: low(dot),
    twoBlocked,
    manyBlocked,
    space: high(space),
    required: low(required),
    chordX: low(chordX),
    tail: tail.status,
    axis: w.axis,
    stop: w.stop,
    corner: tail.corner,
    last: tail.last,
  };
}

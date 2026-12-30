import { demo } from "./receiver";
import { defaultLow } from "./low";
import type { Wall } from "./vent";
import { Vector3 as V } from "three";
import { farTurn } from "./bypass";
import { seat } from "./pitch";
import { tee } from "./vent";
import type { Receiver } from "./receiver";
import type { InletSetting } from "./plumb";
import type { LowSettings } from "./low";

const at = (p: V, u: V, d: number) => p.clone().addScaledVector(u, d);
const sweep = 3.25;
export type ReverseSettings = { span: number; tail: number; roll: number };
export const baseReverse = { span: 11, tail: 1.625, roll: 0 };
export type InletMode = "pair" | "inclined" | "pitched";
export function reverse(
  r: Receiver,
  settings: InletSetting,
  low: LowSettings,
  choice: ReverseSettings,
  lock?: { arm: number; shoulder: V; root: V; tip: V },
  mode: InletMode = "pair",
) {
  const { section: p, main: m } = r;
  const { pitch, deck, required, side, source, fraction } = settings;
  const { span, tail, roll } = choice;
  if (!(
    m.sign === 1 &&
    p.grade === 0.25 &&
    pitch === p.grade &&
    fraction >= 0 &&
    fraction <= 1 &&
    low.bay.studs.length > 0 &&
    low.bay.studs.every(Number.isFinite) &&
    r.fixtureZ !== undefined &&
    span >= 8 &&
    tail >= 1.5 &&
    Math.abs(roll) <= 45
  ))
    throw Error("Unsupported reverse arm");
  const hand = Math.sign(m.x - p.extent.shower);
  const g = p.grade / 12,
    c = 1 / Math.hypot(1, g),
    s = c * g;
  const v = new V(0, -s, c);
  const crossZ = (-s * s) / c,
    crossX = hand * Math.sqrt(c * c - crossZ * crossZ);
  const b = new V(crossX, -s, crossZ);
  // Reflect the outlet plan heading across the horizontal cross axis.
  // This preserves both true right angles even at positive grade.
  const heading = new V(
    (2 * crossZ * crossX) / (c * c),
    0,
    (2 * crossZ * crossZ) / (c * c) - 1,
  );
  const w = heading.clone().multiplyScalar(c).setY(-s);
  const normal = heading.clone().multiplyScalar(-s).setY(-c);
  const away = new V(hand * heading.z, 0, -hand * heading.x);
  const turn = (roll * Math.PI) / 180;
  const direct = mode !== "pair";
  if (direct && lock)
    throw Error("A held 326 pair requires its original inlet");
  const k = mode === "pitched" ? new V(0, -1, 0) : normal;
  const up = normal
    .clone()
    .multiplyScalar(-Math.cos(turn))
    .addScaledVector(away, Math.sin(turn));
  const shower = new V(p.extent.shower, deck, r.fixtureZ);
  const theta = Math.PI / 8,
    h = Math.cos(theta),
    z = (-h * s) / (1 + c);
  const middle = heading
    .clone()
    .multiplyScalar(z)
    .addScaledVector(away, -side * Math.sqrt(Math.sin(theta) ** 2 - z * z))
    .setY(-h);
  const stop326 = source === "print" ? 11 / 16 : 0.69;
  const reach = source === "print" ? 6.59375 : 6.81;
  const offset = middle
    .clone()
    .multiplyScalar(stop326 + 1.5)
    .addScaledVector(k, 1.5 - 2.5);
  const ref = at(direct ? shower : shower.clone().add(offset), w, reach);
  const run = tee.outlet + tail + sweep;
  const after = at(at(ref, w, run), b, span);
  const atX = (x: number) => ({
    ...r,
    section: { ...p, extent: { ...p.extent, shower: x } },
  });
  const grade = { vary: "diagonal", inPerFt: pitch } as const;
  const d = (l: number, leg = 0) =>
    farTurn(
      atX(after.x + w.x * l + k.x * leg),
      { z: after.z + w.z * l + k.z * leg, depth: 0, reach: 0 },
      source,
      undefined,
      grade,
    ).interval[0];
  const depth = d(0),
    rate = d(1) - depth;
  const height = (deck + low.bay.plate) / 2;
  // Advancing the takeoff increases each turn's Z by w.z per inch.
  // The shifted X changes diagonal travel too. Both are affine as long
  // as the return stays on the same side of the main.
  const zRate = up.z / up.y;
  const tap0 = depth - s * (run + span);
  let arm =
    lock?.arm ??
    (low.z - ref.z - zRate * (height + tap0)) / (w.z + zRate * rate);
  let leg = 0;
  const delta = direct ? d(0, 1) - depth : 0;
  if (direct) {
    // The shower center at the deck and the main determine two linear
    // equations for the drop to the virtual trap corner and the arm cut.
    const drop = (l: number) =>
      (tap0 + deck - s * reach + (rate - s) * l) / (-k.y - delta);
    const miss = (l: number) =>
      ref.z +
      w.z * l +
      k.z * drop(l) +
      zRate * (height + tap0 + rate * l + delta * drop(l)) -
      low.z;
    arm = -miss(0) / (miss(1) - miss(0));
    leg = drop(arm);
  }
  const outletDepth = lock
    ? -lock.shoulder.y
    : tap0 + arm * (rate - s) + delta * leg;
  const shoulder = at(ref, k, leg).setY(-outletDepth);
  const corner = at(shoulder, w, -reach);
  const inlet = at(corner, k, 2.5);
  const second = direct ? inlet.clone() : at(inlet, k, -1.5);
  const first = direct ? inlet.clone() : at(second, middle, -(stop326 + 1.5));
  const tap = at(shoulder, w, arm);
  const root = at(tap, up, tee.branch);
  const face = at(root, up, tee.insert);
  const bore = at(tap, up, (height - tap.y) / up.y);
  const tip = at(tap, up, (deck + 12 - tap.y) / up.y);
  if (lock && (!lock.root.equals(root) || !lock.tip.equals(tip)))
    throw Error("Cannot change a held vent");
  const near = at(tap, w, run),
    far = at(near, b, span);
  const start = { z: far.z, depth: -far.y, reach: 0 };
  const receiver = atX(far.x);
  const refQ = farTurn(receiver, start, source, undefined, grade);
  const q = farTurn(
    receiver,
    start,
    source,
    refQ.lower + fraction * (refQ.upper - refQ.lower),
    grade,
  );
  const body = seat(r, source, corner, -k.y, s, required);
  const feed = q.pipes.feed.length - sweep;
  const outside = 1.25 * Math.hypot(up.x, up.z);
  const lip = direct
    ? -inlet.y + k.y * 0.75 - 1.5 * Math.hypot(k.x, k.z)
    : -first.y - stop326 - 0.75;
  const showerNeed = (od: number) =>
    direct ? (od + 2 * deck * Math.hypot(k.x, k.z)) / -k.y : od;
  const drop = direct ? leg + 2.5 : deck - first.y - stop326;
  const ventTop = -face.y - outside;

  const residual = Math.max(
    Math.abs(w.dot(b)),
    Math.abs(b.dot(v)),
    Math.abs(w.dot(up)),
    q.inlet.distanceTo(far),
    direct
      ? at(shower, k, drop).distanceTo(inlet)
      : Math.hypot(shower.x - first.x, shower.z - first.z),
    Math.abs(bore.z - low.z),
    q.terminalError,
  );
  return {
    r,
    settings,
    low,
    mode,
    drop,
    physicalHole: showerNeed(2.375),
    targetHole: showerNeed(2.5),
    choice,
    arm,
    run,
    reach,
    w,
    v,
    b,
    k,
    middle,
    up,
    shower,
    first,
    second,
    corner,
    inlet,
    shoulder,
    tap,
    root,
    face,
    bore,
    tip,
    near,
    far,
    q,
    body,
    feed,
    lip,
    ventTop,
    residual,
  };
}

export type Reverse = ReturnType<typeof reverse>;
export type WallEntry = "square" | "angled";
export function checkReverse(
  h: Reverse,
  entry: WallEntry = "angled",
  behind = 0,
) {
  const {
    r,
    settings,
    low,
    choice,
    arm,
    w,
    b,
    v,
    q,
    near,
    far,
    ventTop,
    lip,
    up,
    tip,
    tap,
    bore,
  } = h;
  const { bay, wall, hole } = low;
  const { section: p } = r;
  if (
    p.gates.length < 2 ||
    !Number.isFinite(behind) ||
    behind < 0 ||
    hole <= 0 ||
    !Number.isFinite(hole)
  )
    throw Error("Check framing and opening");
  const slab = settings.deck + bay.plate;
  const atY = (y: number) => at(tap, up, (y - tap.y) / up.y);
  const lower = atY(0),
    upper = atY(slab);
  const bounds = (a: number, d: number, x: number) =>
    Math.max(Math.min(a, d) - x, x - Math.max(a, d), 0);
  // A section of a tipped cylinder at a horizontal plane has a projected
  // half-width r*hypot(1,slope) on each coordinate. Test both faces and
  // the continuous line between, including where it crosses a stud center.
  const fx = Math.hypot(1, up.x / up.y),
    fz = Math.hypot(1, up.z / up.y);
  const toStud = (x: number, y: number) =>
    Math.min(...bay.studs.map((a) => bounds(x, y, a))) - bay.studWidth / 2;
  const stud = toStud(upper.x, tip.x) - 0.95 * fx;
  const studSeat =
    entry === "angled"
      ? toStud(upper.x, upper.x) - (hole / 2) * fx
      : toStud(bore.x, bore.x) - hole / 2;
  const wallGap =
    Math.min(wall.face - upper.z, wall.face - tip.z, upper.z, tip.z) -
    0.95 * fz;
  const edge =
    entry === "angled"
      ? Math.min(wall.face - lower.z, wall.face - upper.z, lower.z, upper.z) -
        (hole / 2) * fz
      : Math.min(bore.z, wall.face - bore.z) - hole / 2;
  const need = (od: number) =>
    entry === "angled" ? od : (od + slab * Math.hypot(up.x, up.z)) / up.y;
  const boreGap = (hole - need(1.9)) / 2;
  const extra = hole - need(2.025);
  const rise = up.y - Math.hypot(up.x, up.z);
  const hand = Math.sign(r.main.x - p.extent.shower);
  const gate = p.gates[0];
  const inBay = (x: number) =>
    Math.min((gate.x - x) * hand, (x - bay.far) * hand) - p.width / 2;
  const next = (x: number) =>
    Math.min((x - gate.x) * hand, (p.gates[1].x - x) * hand) - p.width / 2;
  const firstRoom =
    Math.min(
      ...[
        h.shower,
        h.second,
        h.corner,
        h.shoulder,
        tap,
        near,
        at(near, w, -sweep),
      ].map((x) => inBay(x.x)),
    ) - 1.5;
  const nextRoom = next(far.x) - 1.5;
  const ventRoom = Math.min(
    Math.min(inBay(tap.x), inBay(h.face.x), inBay(lower.x)) - 1.25,
    inBay(lower.x) - 0.95 * fx,
  );
  // A circular sweep is contained by the triangle of tangent points
  // and virtual corner. Split it at 11.25 degrees: each subarc lies in
  // the triangle given by its endpoints and line intersection.
  const bendPoints = (p: V, a: V, d: V) => {
    const pivot = at(at(p, a, -sweep), d, sweep);
    const step = Math.PI / 16;
    const pos = (t: number) =>
      at(at(pivot, a, sweep * Math.sin(t)), d, -sweep * Math.cos(t));
    return Array.from({ length: 8 }, (_, i) => {
      const t = step * i;
      const tangent = a
        .clone()
        .multiplyScalar(Math.cos(t))
        .addScaledVector(d, Math.sin(t));
      return [
        pos(t),
        at(pos(t), tangent, sweep * Math.tan(step / 2)),
        pos(t + step),
      ];
    });
  };
  const arc1 = bendPoints(near, w, b),
    arc2 = bendPoints(far, b, v);
  const arcGap = (abc: V[]) =>
    Math.min(
      ...p.gates.map((g) => {
        const dx =
          bounds(
            Math.min(...abc.map((q) => q.x)),
            Math.max(...abc.map((q) => q.x)),
            g.x,
          ) -
          p.width / 2;
        const dz = -Math.max(...abc.map((q) => q.z));
        return Math.hypot(Math.max(0, dx), Math.max(0, dz)) - 1.5;
      }),
    );
  const crossRoom = Math.min(
    ...[...arc1, ...arc2].map(arcGap),
    -Math.max(near.z, far.z) - 1.5,
  );
  const depthRoom = Math.min(-tap.y - 1.5, -near.y - 1.5, -far.y - 1.5);
  const bodyRadius = 1.5;
  const behindNeed = bodyRadius - Math.min(near.z, far.z);
  const rear = behind - behindNeed;
  // At the far end the graded pipe reaches its lowest section under
  // these joists. Beyond them the trial assumes unrestricted space.
  const ceiling =
    p.joistDepth -
    Math.max(
      -far.y + 1.5,
      -far.y + ((r.extent - far.z) * p.grade) / 12 + 1.1875 / q.c,
      r.main.depth + ((r.extent - r.main.z) * p.grade) / 12 + 1.75 / q.c,
    );
  const lengths = [
    h.drop,
    arm - tee.inlet,
    choice.tail,
    choice.span - 2 * sweep,
    h.feed,
    q.pipes.diagonal.length,
    q.pipes.upstream.length,
    q.pipes.downstream.length,
    h.root.distanceTo(tip),
  ];
  const lengthGap = Math.min(
    ...lengths.slice(1, 6).map((x) => x - 1.5),
    lengths[8] - 0.687,
  );
  const branch = arm + h.reach;
  const okArm = arm >= 4 && branch <= 60 && branch * q.sf <= 2;
  const projection = (far.x - r.main.x) * (gate.x - r.main.x) > 0;
  const checks = {
    geometry: q.valid && projection && h.residual <= 1e-8,
    body: h.body.state === "within",
    elbow: lip >= 0,
    arm: okArm,
    links: lengthGap >= -1e-9,
    ventHub: ventTop >= 0,
    ventRise: rise >= 0,
    stud: stud >= 0,
    seat: studSeat >= 0,
    wall: wallGap >= 0,
    edge: edge >= 0,
    bore: boreGap >= 0,
    first: firstRoom >= 0,
    next: nextRoom >= 0,
    ventBay: ventRoom >= 0,
    turns: crossRoom >= 0,
    deck: depthRoom >= 0,
    ceiling: ceiling >= 0,
    shower: settings.hole >= h.physicalHole && h.drop >= 0.75,
    header: !settings.header,
    rear: rear >= 0,
  };
  const fails = Object.keys(checks).filter(
    (k) => !checks[k as keyof typeof checks],
  );
  const status = fails.length
    ? "miss"
    : extra < 0 || settings.hole < h.targetHole
      ? "allowance"
      : "conditional";
  return {
    h,
    entry,
    behind,
    slab,
    lower,
    upper,
    stud,
    studSeat,
    wallGap,
    edge,
    boreGap,
    extra,
    rise,
    firstRoom,
    nextRoom,
    ventRoom,
    crossRoom,
    depthRoom,
    behindNeed,
    rear,
    ceiling,
    lengths,
    checks,
    fails,
    status,
  };
}
export function reverseExample() {
  const r = demo();
  r.section.extent.shower = -4.75;
  r.fixtureZ = 28;
  return r;
}
export function reverseInput(
  r: Receiver,
  wall: Wall,
  job?: Record<string, unknown>,
) {
  return { ...defaultLow(r, wall, job), z: wall.face / 2 + 0.6 };
}
export const nearTurn = { span: 8.4, tail: 1.5, roll: 39 };
export function reversePacket(t: ReturnType<typeof checkReverse>) {
  if (t.fails.length) throw Error("No supported reverse trial");
  const { h } = t;
  return {
    scope:
      "Geometric test only. Requires open space past both ends, trial 401 takeoff, plate and deck opening, and onward vent. Check molded pitch, framing, permission and installation.",
    r: h.r,
    ...(h.mode === "pair"
      ? {}
      : {
          inletMode: h.mode,
          physicalHole: h.physicalHole,
          targetHole: h.targetHole,
        }),
    settings: h.settings,
    low: h.low,
    choice: h.choice,
    behind: t.behind,
    entry: t.entry,
    cuts: t.lengths,
    bore: h.bore,
    tip: h.tip,
    station: h.q.t,
    grade: h.q.diag,
    lip: h.lip,
    ventTop: h.ventTop,
    behindNeed: t.behindNeed,
  };
}

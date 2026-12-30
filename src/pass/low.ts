import { parseFeet } from "../units";
import { Vector3 as V } from "three";
import { inspectBore } from "../shower/opening";
import { plumb, plumbPacket, type InletSetting } from "./plumb";
import type { Receiver } from "./receiver";
import type { Wall } from "./vent";

const at = (p: V, u: V, d: number) => p.clone().addScaledVector(u, d);
export type Bay = {
  near: number;
  far: number;
  studs: number[];
  studWidth: number;
  plate: number;
};
export type LowSettings = {
  wall: Wall;
  bay: Bay;
  arm: number;
  cut: number;
  hole: number;
  z: number;
};
export const parts = {
  through: 4.25,
  short: 11 / 32,
  branch: 3.375,
  bend: 1.125,
  knee: 1.75,
  lip: 0.687,
  envelope: 1.25,
};
export function lowReturn(
  r: Receiver,
  settings: InletSetting,
  low: LowSettings,
) {
  const { wall, bay, arm, cut, hole, z } = low;
  if (!(
    r.main.sign === 1 &&
    r.section.grade === 0.25 &&
    wall.face > 0 &&
    wall.rim === 6 &&
    arm > 0 &&
    cut > 0 &&
    hole > 0 &&
    z >= 0 &&
    z <= wall.face &&
    bay.plate > 0 &&
    bay.near !== bay.far &&
    bay.studs.every(Number.isFinite) &&
    bay.studs.length &&
    bay.studWidth > 0
  ))
    throw Error("Check wall and branch geometry");
  const a = plumb(r, settings);
  const { trial: t, body } = a.base;
  const { q, deck, shoulder } = t;
  const { u, cf: c, sf: s } = q;
  const { through, short, branch, bend, knee, lip, envelope } = parts;
  const toward = Math.sign(bay.far - bay.near);
  // Return uphill along -u. The side leg has that same rise per foot
  // of plan and its dot product with -u is cos 45° at both ends.
  const f = (Math.SQRT1_2 - s * s) / c;
  const side = new V(toward * Math.sqrt(1 - f * f - s * s), s, -f);
  const back = u.clone().negate(),
    up = new V(0, c, s);
  const tap = at(shoulder, u, arm);
  const before = at(tap, u, -(through - short)),
    after = at(tap, u, short);
  const root = at(tap, side, branch),
    far = at(root, side, cut);
  const turn = at(far, side, bend);
  const start = at(turn, back, bend);
  // Center riser at half the combined floor and sole plate thickness.
  // The return and riser are orthogonal. Project the bore onto the return.
  const slab = deck + bay.plate;
  const target = new V(turn.x, slab / 2, z);
  const elbow = at(turn, back, target.clone().sub(turn).dot(back));
  const stop = at(elbow, u, knee);
  const rise = at(elbow, up, knee),
    face = at(rise, up, lip);
  const tip = at(elbow, up, (deck + wall.rim + 6 - elbow.y) / c);
  const bore = inspectBore(
    { id: "plate", center: target, diameterIn: hole },
    slab,
    elbow,
    up,
    1.9,
    0.125,
  );
  const cuts = [
    arm - (through - short),
    t.feed - arm - short,
    cut,
    stop.clone().sub(start).dot(back),
    tip.clone().sub(rise).dot(up),
  ];
  // These two vertical margins vary oppositely with drain diagonal pitch.
  const hub = -face.y - envelope * s;
  const trap = body.lower;
  const balance = Math.min(trap, hub);
  const frame = Math.min(
    (tap.x - bay.near) * toward - 1.5 - r.section.width / 2,
    (bay.far - turn.x) * toward - r.section.width / 2 - envelope,
  );
  const byStud =
    Math.min(...bay.studs.map((x) => Math.abs(turn.x - x))) -
    bay.studWidth / 2 -
    hole / 2;
  const edge = Math.min(z - hole / 2, wall.face - z - hole / 2);
  const endGap = Math.min(tip.z, wall.face - tip.z) - 0.95 / c;
  // Keep return pipe to the side even past the offset shower inlet.
  const lateral = (turn.x - tap.x) * toward;
  const separation =
    lateral - Math.max(0, (a.shower.x - tap.x) * toward) - 1.5 - envelope;
  const links = Math.min(
    cuts[0] - 1.5,
    cuts[1] - 1.5,
    cut - 2 * lip,
    cuts[3] - 2 * lip,
    cuts[4] - lip,
  );
  const weir = arm + shoulder.distanceTo(t.corner);
  const deckGap = Math.min(
    -before.y - 0.75 * s - 1.5,
    -turn.y - envelope,
    -elbow.y - envelope,
  );
  const residual = Math.max(
    Math.abs(side.dot(back) - Math.SQRT1_2),
    Math.abs(side.length() - 1),
    Math.abs(back.dot(up)),
    at(elbow, up, (slab / 2 - elbow.y) / c).distanceTo(target),
    a.error,
  );
  const status =
    residual > 1e-8
      ? "axes"
      : !a.exportable && a.status !== "height"
        ? "drain"
        : arm < 4 || weir > 60 || weir * s > 2
          ? "arm"
          : links < -1e-9
            ? "cuts"
            : Math.min(frame, byStud, edge, endGap, separation, deckGap) < 0
              ? "frame"
              : bore.radialGap < 0
                ? "opening"
                : body.state !== "within"
                  ? "trap"
                  : hub < 0
                    ? "hub"
                    : bore.diameterMargin < 0
                      ? "allowance"
                      : "exception";
  return {
    a,
    low,
    side,
    back,
    up,
    tap,
    before,
    after,
    root,
    far,
    turn,
    start,
    elbow,
    stop,
    rise,
    face,
    tip,
    bore,
    cuts,
    hub,
    trap,
    balance,
    frame,
    byStud,
    edge,
    endGap,
    separation,
    links,
    weir,
    deckGap,
    residual,
    status,
  } as const;
}
export type Low = ReturnType<typeof lowReturn>;
export function levelReturn(
  r: Receiver,
  settings: InletSetting,
  low: LowSettings,
  margin = 0,
) {
  if (!(margin >= 0 && Number.isFinite(margin))) throw Error("Check reserve");
  // At equal feed and main grade, steepening the diagonal raises
  // the trap monotonically. It raises the return by the same amount
  // in wall-normal projection. Invert the two constraints separately.
  const atPitch = (pitch: number) => lowReturn(r, { ...settings, pitch }, low);
  const min = r.section.grade,
    max = 1;
  function threshold(increasing: (v: Low) => number) {
    if (increasing(atPitch(min)) >= 0) return min;
    if (increasing(atPitch(max)) < 0) return Infinity;
    let lo = min,
      hi = max;
    for (let i = 0; i < 44; i++) {
      const m = (lo + hi) / 2;
      if (increasing(atPitch(m)) >= 0) hi = m;
      else lo = m;
    }
    return hi;
  }
  const first = threshold((v) => v.trap - margin),
    last = threshold((v) => margin - v.hub);
  const pick = Math.min(
    max,
    threshold((v) => v.trap - v.hub),
  );
  const trial = atPitch(pick);
  const window =
    first > max || first > last || trial.balance < margin
      ? null
      : { lo: first, hi: Math.min(max, last) };
  return { trial, window, margin };
}
export function lowPacket(b: Low) {
  if (b.status !== "exception" && b.status !== "allowance")
    throw Error("No return to replay");
  return {
    scope:
      "Geometry trial only. Below-rim low return, tap, wall hole and small bends require separate acceptance. Verify the exterior profiles, pitch, vent sizing, framing and onward connection.",
    drain: plumbPacket(b.a),
    low: b.low,
    cuts: b.cuts,
    tip: b.tip,
    hub: b.hub,
    trap: b.trap,
    status: b.status,
  };
}

export function returnBay(r: Receiver, job?: Record<string, unknown>): Bay {
  const near = r.section.gates[0].x,
    x = r.section.extent.shower;
  const hand = Math.sign(x - near);
  if (!job)
    return {
      near,
      far: near + 16 * hand,
      studs: [x - 16, x, x + 16],
      studWidth: 1.5,
      plate: 1.5,
    };
  const inches = (v: unknown) => {
    const n = typeof v === "string" ? parseFeet(v) : null;
    if (n === null || !Number.isFinite(n)) throw Error("Check wall dimensions");
    return n * 12;
  };
  const far = near + hand * Number(job.joistSpacingIn);
  const start = inches(job.studOffset ?? "0"),
    width = inches(job.wallLength),
    step = Number(job.studSpacingIn);
  if (!(
    step >= 4 &&
    step <= 48 &&
    far >= 0 &&
    far <= width &&
    Math.abs(start) <= width &&
    width <= 1200 &&
    Math.abs(x - near) < Math.abs(far - near)
  ))
    throw Error("Check the side bay and wall grid");
  const studs: number[] = [];
  for (
    let a = Math.max(0, Math.ceil(-start / step));
    start + a * step <= width;
    a++
  )
    studs.push(start + a * step);
  if (!studs.length) throw Error("No stud grid");
  return { near, far, studs, studWidth: 1.5, plate: 1.5 };
}
export function defaultLow(
  r: Receiver,
  wall: Wall,
  job?: Record<string, unknown>,
): LowSettings {
  return {
    wall,
    bay: returnBay(r, job),
    arm: 24,
    cut: 1.5,
    hole: 2.125,
    z: wall.face / 2,
  };
}
// Allow any low point between inlet axis and outlet stop. Compare
// both limits with the exact same elbow, deck and pitch assumptions.
export function depthTrade(b: Low) {
  const { body, trial: t } = b.a.base;
  const { sf: s, cf: c } = t.q;
  const offset = t.shoulder.z;
  const { low } = b,
    { knee, lip, envelope, branch, bend } = parts;
  const floor = (b.a.settings.deck + low.bay.plate) / 2;
  const cost =
    (offset - low.z) * s * c +
    floor * s * s +
    (branch + low.cut + bend) * s * (1 - Math.SQRT1_2);
  const scale = c * c;
  const minDepth = (cost + (knee + lip) * c + envelope * s) / scale;
  const maxDepth = body.height - body.radius - body.B * c;
  const reserve = (maxDepth - minDepth) * scale;
  const favorable = reserve + body.A * s * scale;
  return {
    cost,
    scale,
    minDepth,
    maxDepth,
    reserve,
    favorable,
    shoulder: -t.shoulder.y,
  };
}

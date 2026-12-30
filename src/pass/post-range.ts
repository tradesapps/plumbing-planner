import {
  add,
  div,
  mul,
  sub,
  sqrt,
  square,
  one,
  unit,
  bound,
  real as R,
  type I,
} from "../bay/bounds";
import { fixedPosts, startMark, template, faces } from "./fixed-posts";
import { direct } from "./direct";
import { headerSite } from "./head";
const c = sqrt(R(0.5));
function gradeTerms(pitch: number) {
  if (!(pitch >= 0.25 && pitch <= 0.26)) throw Error("Check upper grade");
  const adjacent = R(12),
    rise = R(pitch);
  const hyp = sqrt(add(square(adjacent), square(rise)));
  const s = div(rise, hyp),
    k = div(adjacent, hyp);
  const f = div(mul(c, sub(one, s)), k),
    b = sqrt(sub(R(0.5), square(f)));
  return { s, k, f, b };
}
const n = (v: bigint) => Number(v) / Number(unit);
// Fixed A/A 323 control. Outward enclosures of the center of the pipe
// at both faces of each drilled hole. Any point in the oblique section
// has support at least r in every direction in the face.
export function postRange(
  shift: number,
  lastError: number,
  extra: boolean,
  limit = 2048,
  reading = 0,
  favorable = false,
  shared?: {
    depth: number;
    pitch?: number;
    extraDiameter?: number;
    accept: (cut: number) => boolean;
  },
) {
  if (
    Math.abs(shift) > 0.05 ||
    Math.abs(lastError) > 0.25 ||
    !Number.isFinite(shift + lastError + reading) ||
    reading < 0 ||
    reading > 1 / 8 ||
    !Number.isInteger(limit) ||
    limit < 0
  )
    throw Error("Outside control range");
  if (
    shared &&
    (shift !== 0 ||
      lastError !== 0 ||
      reading > 1 / 16 ||
      favorable ||
      !(shared.depth >= 1.5 && shared.depth <= 2))
  )
    throw Error("Shared wall only");
  const pitch = shared?.pitch ?? 0.25;
  const { s, k, f, b } = gradeTerms(pitch);
  const custom = shared?.extraDiameter;
  if (
    custom !== undefined &&
    (extra || reading !== 0 || !(custom >= 0 && custom <= 0.125))
  )
    throw Error("Check extra diameter");
  let blockedByVent = 0;
  const seed = template(
    direct(headerSite().site, "inclined", "table", 1, 2.625),
  );
  const start = seed.start;
  const target = add(R(startMark), R(shift));
  const x = sub(R(36), R(start.x)),
    z = sub(target, R(start.z)),
    l2 = add(square(x), square(z));
  const radius =
    custom === undefined
      ? extra
        ? R(1.0125)
        : R(0.95)
      : add(R(0.95), mul(R(0.5), R(custom)));
  // The translated center moves with both faces. A larger aperture is
  // only a necessary test. It can never produce a physical witness.
  const boundary = add(R(1.0625), R(favorable ? reading : -reading));
  function reject(link: I) {
    if (target.hi < R(1.5).lo || target.lo > R(2).hi) return true;
    const span = add(link, R(2.26)),
      rear = R(5.32);
    const lateral = mul(add(span, rear), b);
    const forward = sqrt(sub(l2, square(lateral)));
    const dx = div(sub(mul(x, forward), mul(z, lateral)), l2);
    const dz = div(add(mul(z, forward), mul(x, lateral)), l2);
    const mx = add(mul(f, dx), mul(b, dz)),
      mz = sub(mul(f, dz), mul(b, dx));
    const outX = mul(dx, k),
      outZ = mul(dz, k);
    const far = sub(target, mul(rear, mz));
    const lip = sub(far, mul(outZ, R(1.817)));
    if ([far, lip].some((v) => v.hi < R(1.25).lo || v.lo > R(2.25).hi))
      return true;
    const xx = add(R(start.x), mul(span, mx)),
      yy = add(add(R(start.y), R(1.13)), mul(span, c)),
      zz = add(R(start.z), mul(span, mz));
    if (shared) {
      // B crosses A at the vertical middle pipe. In plan all eligible
      // centers are inside [13.5,25] x [1.5-depth,2]. The normal foot
      // lies within the straight vent and the front side is too shallow.
      const slope = div(outZ, outX);
      const ventZ = (at: number) => add(zz, mul(slope, sub(R(at), xx)));
      const reach = mul(R(2.1375), sqrt(add(one, square(slope))));
      const seatX = add(xx, mul(outX, R(1.13)));
      const endX = sub(sub(R(36), mul(rear, mx)), mul(outX, R(1.13)));
      if (
        slope.lo < 0n ||
        slope.hi > R(0.03).lo ||
        seatX.hi > R(11).lo ||
        endX.lo < R(27.5).hi ||
        ventZ(13.5).lo < R(0).lo ||
        ventZ(25).hi > R(3.5).hi
      )
        throw Error("Check straight vent coverage");
      const front = sub(R(2), ventZ(13.5));
      const back = sub(add(ventZ(25), R(shared.depth)), R(1.5));
      if (front.hi < reach.lo && back.hi < reach.lo) {
        blockedByVent++;
        return true;
      }
    }
    for (const [i, h] of seed.hits.entries())
      for (const face of [-0.75, 0.75]) {
        const along = div(sub(add(R(h.p.x), R(face)), xx), outX);
        const y = sub(add(yy, mul(along, s)), R(h.p.y));
        const u = sub(
          add(zz, mul(along, outZ)),
          add(R(h.p.z), R(i === 2 ? lastError : 0)),
        );
        const d = sqrt(add(square(y), square(u)));
        let support = radius;
        if (d.lo > 0n) {
          const slope = div(add(mul(y, s), mul(u, outZ)), mul(d, outX));
          support = mul(radius, sqrt(add(one, square(slope))));
        }
        if (add(d, support).lo > boundary.hi) return true;
      }
    return false;
  }
  const todo = [bound(R(4.375).lo, R(4.875).hi)];
  let possible = false;
  let checked = 0,
    unresolved = 0,
    removed = 0;
  let witness: ReturnType<typeof fixedPosts> | null = null;
  for (; checked < todo.length && checked < limit;) {
    const box = todo[checked++];
    if (reject(box)) {
      removed++;
      continue;
    }
    const half = (box.lo + box.hi) / 2n;
    const row = fixedPosts(seed, shift, n(half), lastError, pitch);
    const room = extra ? row.extra.reserve : row.physical.gap;
    if (favorable && room >= -reading) {
      possible = true;
      break;
    }
    if (
      !favorable &&
      (!shared || shared.accept(row.cut)) &&
      (custom === undefined ||
        row.posts.every((p) =>
          faces(row.fixed.seat, row.fixed.out, p.p, 1.5, 2.125, custom).every(
            (face) => face.reserve > 1e-10,
          ),
        )) &&
      (row.fixed.status === "conditional" ||
        (!extra && row.fixed.status === "allowance")) &&
      (reading === 0 ||
        (room > reading + 1e-10 && row.posts.every((p) => p.wood > reading)))
    ) {
      witness = row;
      break;
    }
    if (n(box.hi - box.lo) < (shared ? 1e-9 : 1e-7)) {
      unresolved++;
      continue;
    }
    todo.push(bound(box.lo, half), bound(half, box.hi));
  }
  const open = todo.length - checked + unresolved;
  return {
    checked,
    removed,
    blockedByVent,
    open,
    witness,
    status: witness
      ? "found"
      : possible
        ? "possible"
        : open
          ? "unfinished"
          : "excluded",
  };
}

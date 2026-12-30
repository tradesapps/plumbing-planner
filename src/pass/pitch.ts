import { Vector3 as V } from "three";
import type { Receiver } from "./receiver";
import type { Dimensions } from "./fall-budget";

export type GradeChoice = { vary: "feed" | "diagonal"; inPerFt: number };
export function directions(r: Receiver, choice?: GradeChoice) {
  const { main: m, section: p } = r;
  const beta = Math.atan(p.grade / 12),
    c = Math.cos(beta),
    s = Math.sin(beta);
  const v = new V(0, -s, m.sign * c);
  const proposed = choice?.inPerFt ?? p.grade;
  if (!(proposed >= p.grade && proposed <= 3))
    throw Error("Pitch outside this trial");
  const alpha = choice?.vary === "feed" ? Math.atan(proposed / 12) : beta;
  const cf = Math.cos(alpha),
    sf = Math.sin(alpha);
  const u = new V(0, -sf, m.sign * cf);
  // In longitudinal section b projects onto the angle bisector of u
  // and v, unless u=v. In that case the two equations coincide and we
  // may roll the diagonal, independently selecting its downward component.
  const sd =
    alpha === beta
      ? Math.sin(Math.atan(proposed / 12))
      : (Math.SQRT1_2 * Math.sin((alpha + beta) / 2)) /
        Math.cos((alpha - beta) / 2);
  const bz = (Math.SQRT1_2 - s * sd) / c;
  const bx = Math.sqrt(1 - bz * bz - sd * sd);
  const b = new V(Math.sign(m.x - p.extent.shower) * bx, -sd, m.sign * bz);
  const threshold =
    12 * Math.tan(beta + 2 * Math.atan((Math.SQRT2 - 1) * Math.tan(beta)));
  const diag = (12 * sd) / Math.sqrt(1 - sd * sd);
  return {
    v,
    c,
    s,
    u,
    cf,
    sf,
    b,
    sd,
    bz,
    bx,
    feedGrade: 12 * Math.tan(alpha),
    diag,
    threshold,
    meetsGrade: alpha === beta || proposed >= threshold,
  };
}
export function seat(
  r: Receiver,
  source: Dimensions,
  corner: V,
  cf: number,
  sf: number,
  required = 0,
) {
  // Compare a chosen body envelope with the largest possible low-point
  // radius. The 706X drawing does not locate the low point longitudinally.
  const [A, B] = source === "print" ? [6.59375, 4.75] : [6.81, 4.88];
  const height = r.section.joistDepth - required;
  const radius = 1.25;
  const shallow = -corner.y + B * cf,
    deep = shallow + A * sf;
  const lower = height - deep - radius,
    upper = height - shallow - radius;
  const headroom = -corner.y - 1.5;
  return {
    A,
    B,
    radius,
    lower,
    upper,
    headroom,
    required,
    height,
    maxRadius: height - deep,
    possibleRadius: height - shallow,
    state:
      upper < 0
        ? "below"
        : lower < 0
          ? "uncertain"
          : headroom < 0.25
            ? "top"
            : "within",
  } as const;
}

// With equal parallel grades the diagonal is a roll about the main.
// The trap corner depth D is base − span·c·tan(roll), decreasing
// monotonically. Invert the exterior and top screens analytically.
export function rollWindow(
  r: Receiver,
  source: Dimensions,
  deck: number,
  required = 0,
) {
  const { section: p, main: m } = r;
  if (r.fixtureZ === undefined) throw Error("Missing shower station");
  const g = p.grade / 12,
    c = 1 / Math.hypot(1, g),
    s = g * c;
  const span = Math.abs(m.x - p.extent.shower);
  const advance = (m.z - r.fixtureZ) * m.sign;
  const base = (deck + m.depth - g * advance) * c * c - deck;
  const { height, A, B, radius } = seat(r, source, new V(), c, s, required);
  const invert = (depth: number) => {
    const phi = Math.atan2(base - depth, span * c);
    const dy = Math.SQRT1_2 * (s + c * Math.sin(phi));
    return (12 * dy) / Math.sqrt(1 - dy * dy);
  };
  // Use only the tested downhill diagonal range. Every station still
  // needs its cut, setback, entry tilt and deck opening checks.
  const lo = Math.max(p.grade, invert(height - radius - B * c - A * s));
  const hi = Math.min(3, invert(1.75));
  return lo > hi ? null : { lo, hi };
}

import {
  separatingJoists,
  phases,
  pinLine,
  reserve,
  type Lane,
  type Mark,
} from "./lanes";

type Plan = { x: number; z: number };
type Arm = { trap: Plan; wall: Plan; height: number };
export type Crawl = {
  kitchen: Arm;
  vanity: Arm;
  shower: Plan;
  closet: Plan;
  phase: number;
  joistBottom: number;
};
const point = (p: Plan, y: number, part: string): Mark => ({
  x: p.x,
  z: p.z,
  y,
  part,
});
const length = (a: Plan, b: Plan) => Math.hypot(a.x - b.x, a.z - b.z);
const fall = (a: Plan, b: Plan) => length(a, b) / 48;

// Four independently clocked sanitary tees on one proposed vertical 3-inch drain.
// All elbows are virtual centerline turns. No socket movement is credited.
// The 706 X is an exception to straight-line interpolation. Report the real
// end of the inlet separately from the beginning of the outlet straight.
export function crawl(c: Crawl) {
  const {
    kitchen: k,
    vanity: v,
    closet: w,
    shower: s,
    joistBottom: bottom,
  } = c;
  const main = k.wall;
  const ks = k.height - fall(k.trap, main),
    vs = v.height - fall(v.trap, v.wall);
  if (!Number.isFinite(bottom) || bottom >= 0)
    throw Error("Joist bottom must be below the datum");
  const showerY = bottom - 5,
    closetY = showerY - 7,
    vanityY = closetY - 7;
  const headS = showerY + fall(s, main);
  const headW = closetY + fall(w, main);
  const headV = vanityY + fall(v.wall, main);
  const mouth = 7.34375 / Math.hypot(1, 1 / 48);
  const t = mouth / length(s, main);
  if (t >= 1) throw Error("Trap extends past stack");
  const out = { x: s.x + (main.x - s.x) * t, z: s.z + (main.z - s.z) * t };
  const tees = [
    point(main, ks, "401 K"),
    point(main, showerY, "401 S"),
    point(main, closetY, "400 W"),
    point(main, vanityY, "401 V"),
  ];
  const lines = [
    pinLine("Kitchen", [point(k.trap, k.height, "trap"), tees[0]]),
    pinLine("Shower inlet", [
      point(s, 0, "drain"),
      point(s, headS - 2.5, "706X stop"),
    ]),
    pinLine("Shower arm", [
      point(out, headS - mouth / 48, "706X face"),
      tees[1],
    ]),
    pinLine("Toilet", [point(w, 0, "flange"), point(w, headW, "329"), tees[2]]),
    pinLine("Vanity", [
      point(v.trap, v.height, "trap"),
      point(v.wall, vs, "401"),
      point(v.wall, headV, "304"),
      tees[3],
    ]),
    pinLine("Stack", tees),
  ];
  // A running height screen, not a claim of molded fit. Envelope extends
  // 1/4 inch radially beyond the largest straight crossing each floor point.
  const lanes: Lane[] = [
    { name: "Stack", x: main.x, radius: 1.75 + 0.25 },
    { name: "Shower", x: s.x, radius: 1.1875 + 0.25 },
    { name: "Toilet", x: w.x, radius: 2.25 + 0.25 },
    { name: "Vanity", x: v.wall.x, radius: 1.1875 + 0.25 },
  ];
  const crossings = lanes
    .slice(1)
    .map((l) => separatingJoists(main.x, l.x, c.phase));
  const checks = lanes.map((l) => ({ ...l, ...reserve(l, c.phase) }));
  // Radii projected onto the vertical axis at a pitched straight.
  const clear = [
    bottom - headS - 1.1875 * Math.hypot(1, 1 / 48),
    bottom - headW - 1.75 * Math.hypot(1, 1 / 48),
    bottom - headV - 1.1875 * Math.hypot(1, 1 / 48),
  ];
  const free = [
    // 706X mouth to 3x2 tee, closet bend to 3 tee, 2 sweep to 3x2 tee.
    (length(s, main) - mouth) * Math.hypot(1, 1 / 48) - 2.875,
    length(w, main) * Math.hypot(1, 1 / 48) - 3.4375 - 3.03125,
    length(v.wall, main) * Math.hypot(1, 1 / 48) - 3.25 - 2.875,
  ];
  return {
    lines,
    checks,
    windows: phases(lanes),
    crossings,
    clear,
    free,
    tees,
    headS,
    headW,
    headV,
  };
}

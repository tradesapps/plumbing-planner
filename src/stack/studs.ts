import { dimensions } from "./parts";
import { type Chain } from "./section";
import { split, bend } from "./access";

export const studs = [12, 28, 44, 60];
export const half = 0.75,
  radius = 2.375 / 2,
  extra = 1 / 16;
export const shell = 1.5; // provisional fitting sweep radius, not a measured bound
export const spans = [32, 34, 36, 38, 40];
export type Jig = { diameter: number; shift: number };
export const reference: Jig = { diameter: 2.625, shift: 0 };
export function holes(c: Chain, j: Jig) {
  return studs.map((x, i) => {
    const washer = i < 2;
    const pitch = (washer ? c.parts.pitch.washer : c.parts.pitch.vanity) / 12;
    const origin = washer ? c.site.washerX : c.site.vanityX;
    const y0 = washer ? c.site.trapY : c.site.vanityY;
    const y = y0 - Math.abs(x - origin) * pitch;
    // Fixed holes in the jig, centered on the 1/4" per foot control lines.
    const center =
      (washer ? 7 : 24) -
      Math.abs(x - (washer ? 0 : 68)) / 48 +
      (i === 1 ? j.shift : 0);
    const physical =
      j.diameter / 2 -
      Math.abs(y - center) -
      half * Math.abs(pitch) -
      radius * Math.hypot(1, pitch);
    return {
      i,
      x,
      y,
      center,
      diameter: j.diameter,
      physical,
      reserve: physical - extra,
      status: physical < 0 ? "wood" : physical < extra ? "allowance" : "free",
    };
  });
}
// The cleanout is confined to the open 12–28 stud bay. Its projection
// translates rigidly with station X. Intersect the two slab limits and
// the two straight pipe constraints to recover the full station band.
export function stations(c: Chain, connector: number, stub: number) {
  const d = dimensions(c.parts.source),
    u = c.axes.left;
  const at = split(c, 20, connector, stub);
  const toLip = d.socket * u.x;
  const swept = [
    at.elbow.x,
    at.riser.b.x,
    at.joint.x,
    at.upstream.b.x - toLip,
    at.downstream.a.x + toLip,
  ];
  const left = 12 + half + shell + 20 - Math.min(...swept);
  const right = 28 - half - shell + 20 - Math.max(...swept);
  const min = Math.max(
    left,
    c.cuts.washer.a.x + (d.wye.run - d.wye.down + 2 * d.socket) * u.x,
  );
  const max = Math.min(
    right,
    c.cuts.washer.b.x - (d.wye.down + 2 * d.socket) * u.x,
  );
  return {
    min,
    max,
    empty: min > max || connector < 2 * d.socket || stub < d.socket,
    drift: (stub + bend) * -u.y,
  };
}
// Fixed arms must be plain pipe for the entire stud crossing. Use the
// same provisional sweep around the hub ends to flag tight profiles.
export function bodyMargin(c: Chain) {
  const d = dimensions(c.parts.source);
  return (
    Math.min(
      12 - half - (c.cuts.washer.a.x + d.socket * c.axes.left.x),
      c.cuts.washer.b.x - d.socket * c.axes.left.x - (28 + half),
      44 - half - (c.cuts.vanity.b.x - d.socket * c.axes.right.x),
    ) - shell
  );
}

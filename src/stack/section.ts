import { Vector3 as V } from "three";
import { dimensions, type Source } from "./parts";

export type Pitch = {
  trap: number;
  washer: number;
  vanity: number;
  inlet: number;
};
export type Site = {
  washerX: number;
  trapY: number;
  vanityX: number;
  vanityY: number;
  stackX: number;
  bottom: number;
  top: number;
  minimum: number;
};
// Control dimensions, independent of the site file. The washer arm is
// approximately 30 inches between the trap outlet region and the stack.
export const section: Site = {
  washerX: 0,
  trapY: 7,
  vanityX: 68,
  vanityY: 24,
  stackX: 36,
  bottom: -6,
  top: 68,
  minimum: 0.25,
};
export const matching: Pitch = {
  trap: 0.25,
  washer: 0.25,
  vanity: 0.25,
  inlet: 0.25,
};
export type Cut = { a: V; b: V; length: number; exposed: number };
export type PortSet = {
  trap: V;
  lower: V;
  upper: V;
  inlet: V;
  entry: V;
  exit: V;
};
export type Arm = "washer" | "vanity" | "link" | "bottom" | "top";
export type FittingSet = { source: Source; pitch: Pitch };
export type Chain = {
  site: Site;
  parts: FittingSet;
  axes: { left: V; right: V };
  ports: PortSet;
  cuts: Record<Arm, Cut>;
};
const Y = new V(0, 1, 0);
export const point = (p: V, u: V, d: number) => p.clone().addScaledVector(u, d);
export function cut(a: V, b: V, axis: V, insertion: number): Cut {
  const delta = b.clone().sub(a),
    length = delta.dot(axis);
  if (delta.addScaledVector(axis, -length).length() > 1e-8)
    throw Error("Off-axis joint");
  return { a, b, length, exposed: length - insertion };
}
export function layout(site: Site, parts: FittingSet): Chain {
  const { pitch, source } = parts;
  const d = dimensions(source);
  const left = new V(12, -pitch.washer, 0).normalize();
  const right = new V(-12, -pitch.vanity, 0).normalize();
  const trap = new V(site.washerX, site.trapY, 0),
    inlet = new V(site.vanityX, site.vanityY, 0);
  const lower = point(trap, left, (site.stackX - site.washerX) / left.x);
  const upper = point(inlet, right, (site.stackX - site.vanityX) / right.x);
  const entry = new V(site.stackX, site.top, 0),
    exit = new V(site.stackX, site.bottom, 0);
  const down = Y.clone().negate();
  return {
    site,
    parts,
    axes: { left, right },
    ports: { trap, lower, upper, entry, exit, inlet },
    cuts: {
      washer: cut(
        point(trap, left, d.trap),
        point(lower, left, -d.branch),
        left,
        2 * d.socket,
      ),
      vanity: cut(inlet, point(upper, right, -d.branch), right, d.socket),
      link: cut(
        point(upper, down, d.down),
        point(lower, Y, d.up),
        down,
        2 * d.socket,
      ),
      top: cut(entry, point(upper, Y, d.up), down, d.socket),
      bottom: cut(point(lower, down, d.down), exit, down, d.socket),
    },
  };
}
export function review(c: Chain) {
  const { pitch: p } = c.parts;
  const failures: string[] = [];
  if (p.trap !== p.washer)
    failures.push("Trap outlet and washer tee pitches differ");
  if (p.inlet !== p.vanity)
    failures.push("Vanity inlet and upper tee pitches differ");
  if (p.washer < c.site.minimum || p.vanity < c.site.minimum)
    failures.push("Insufficient fall");
  if (Object.values(c.cuts).some((pipe) => pipe.exposed < 0))
    failures.push("No room between fitting lips");
  if (c.ports.lower.y >= c.ports.upper.y) failures.push("Entry order reversed");
  return failures;
}

// Use the candidate lengths alone. Work from the two independent upstream
// datums into the stack. Then reconstruct each vertical cut from its own side.
// A mismatched port pitch cannot be hidden by adjusting the stack station.
export function replay(
  site: Site,
  parts: FittingSet,
  lengths: Record<Arm, number>,
) {
  const d = dimensions(parts.source),
    p = parts.pitch;
  const arm = (
    x: number,
    y: number,
    sign: number,
    slope: number,
    L: number,
  ) => {
    const angle = Math.atan2(slope, 12);
    return new V(x + sign * L * Math.cos(angle), y - L * Math.sin(angle), 0);
  };
  const low = arm(
    site.washerX,
    site.trapY,
    1,
    p.trap,
    d.trap + lengths.washer + d.branch,
  );
  const high = arm(
    site.vanityX,
    site.vanityY,
    -1,
    p.inlet,
    lengths.vanity + d.branch,
  );
  const fromTop = site.top - lengths.top - d.up;
  const fromBottom = site.bottom + lengths.bottom + d.down;
  const fromPair = high.y - d.down - lengths.link - d.up;
  const error = Math.max(
    Math.abs(site.stackX - low.x),
    Math.abs(site.stackX - high.x),
    Math.abs(low.y - fromPair),
    Math.abs(low.y - fromBottom),
    Math.abs(high.y - fromTop),
  );
  return {
    low,
    high,
    error,
    aligned: p.trap === p.washer && p.inlet === p.vanity,
  };
}
export const lengths = (c: Chain) => ({
  washer: c.cuts.washer.length,
  vanity: c.cuts.vanity.length,
  link: c.cuts.link.length,
  top: c.cuts.top.length,
  bottom: c.cuts.bottom.length,
});
export function held(a: Cut, b: Cut) {
  return a.a.distanceTo(b.a) <= 1e-9 && a.b.distanceTo(b.b) <= 1e-9;
}

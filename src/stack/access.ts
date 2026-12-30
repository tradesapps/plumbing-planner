import { Vector3 as V } from "three";
import { dimensions } from "./parts";
import { point, cut, lengths, replay, type Chain, type Cut } from "./section";

// All stations and cuts use inch units. Keep the cleanout in the
// wall plane. Rotation around the run is not a free pitch correction.
export const bend = 1.5; // 2″ ABS 321, April 2026 p. 32 and the 2″ Revit row
export type Split = {
  x: number;
  joint: V;
  elbow: V;
  upstream: Cut;
  downstream: Cut;
  diagonal: Cut;
  riser: Cut;
};
export function split(
  c: Chain,
  x: number,
  connector: number,
  stub: number,
): Split {
  const d = dimensions(c.parts.source),
    u = c.axes.left;
  const up = new V(-u.y, u.x, 0);
  const diag = up.clone().sub(u).normalize();
  const joint = point(c.ports.trap, u, (x - c.site.washerX) / u.x);
  const elbow = point(joint, diag, d.wye.side + connector + bend);
  return {
    x,
    joint,
    elbow,
    upstream: cut(
      c.cuts.washer.a,
      point(joint, u, d.wye.down - d.wye.run),
      u,
      2 * d.socket,
    ),
    downstream: cut(
      point(joint, u, d.wye.down),
      c.cuts.washer.b,
      u,
      2 * d.socket,
    ),
    diagonal: cut(
      point(joint, diag, d.wye.side),
      point(elbow, diag, -bend),
      diag,
      2 * d.socket,
    ),
    riser: cut(
      point(elbow, up, bend),
      point(elbow, up, bend + stub),
      up,
      d.socket,
    ),
  };
}
export function validSplit(r: Split) {
  return [r.upstream, r.downstream, r.diagonal, r.riser].every(
    (k) => k.exposed >= -1e-9,
  );
}
export function replaySplit(c: Chain, r: Split) {
  const d = dimensions(c.parts.source),
    l = lengths(c);
  l.washer = r.upstream.length + d.wye.run + r.downstream.length;
  const ends = replay(c.site, c.parts, l);
  const angle = Math.atan2(c.parts.pitch.trap, 12);
  const xy = (x: number, y: number, theta: number, distance: number) =>
    new V(x + distance * Math.cos(theta), y + distance * Math.sin(theta), 0);
  const J = xy(
    c.site.washerX,
    c.site.trapY,
    -angle,
    d.trap + r.upstream.length + d.wye.run - d.wye.down,
  );
  const E = xy(
    J.x,
    J.y,
    (3 * Math.PI) / 4 - angle,
    d.wye.side + r.diagonal.length + bend,
  );
  const end = xy(E.x, E.y, Math.PI / 2 - angle, bend + r.riser.length);
  return {
    aligned: ends.aligned,
    error: Math.max(
      ends.error,
      J.distanceTo(r.joint),
      E.distanceTo(r.elbow),
      end.distanceTo(r.riser.b),
    ),
    end,
    offPlumb: end.x - E.x,
  };
}

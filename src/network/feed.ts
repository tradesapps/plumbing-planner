import { dist, dot, sub } from "../geom";
import { PIPE_OD } from "../data/fittings";
import { hubDepth } from "../route-fit";
import { at, unit } from "./geometry";
import { clearMember } from "./space";
import type { Result, Site, Shell } from "./model";

export type Feed = {
  leg: number;
  fromStart: number;
  fromEnd: number;
  cut: number;
  openings: string[];
  startStop: string;
  endStop: string;
};
// The loose, straight cut is coaxial with its proposed bores before
// insertion. Find a conservative staging length on each side. An open
// end outside the room, a splice or a different sequence can change this.
export function staging(site: Site, q: Result): Feed[] {
  if (!site.floor) return [];
  const f = site.floor;
  const feeds: Feed[] = [];
  for (const [leg, l] of q.legs.entries()) {
    const u = unit(l.a, l.b);
    const holes = q.bores.filter((h) => {
      const station = dot(sub(h.at, l.a), u);
      return (
        station >= 0 &&
        station <= dist(l.a, l.b) &&
        dist(at(l.a, u, station), h.at) < 1e-6
      );
    });
    if (!holes.length) continue;
    const radius = PIPE_OD[l.size] / 2;
    const cut =
      l.exposed +
      (Number(l.start > 0 || l.from === "Vent") + Number(l.end > 0)) *
        hubDepth[l.size];
    const openings = holes.map((h) => h.wood);
    const other = site.wood.filter((w) => !openings.includes(w.id));
    // Nearest point at which an entire flat end disk remains outside
    // a slab. Contact at the starting face is allowed.
    const faces = holes.map((h) => {
      const w = site.wood.find((w) => w.id === h.wood)!;
      const d = dot(h.axis, sub(w.max, w.min));
      const cos = Math.abs(dot(u, h.axis));
      const reach =
        (d / 2 + radius * Math.sqrt(Math.max(0, 1 - cos * cos))) / cos;
      const along = dot(sub(h.at, l.a), u);
      return [along - reach, along + reach];
    });
    function room(sign: number) {
      const edge =
        sign < 0
          ? Math.min(...faces.map((a) => a[0]))
          : Math.max(...faces.map((a) => a[1]));
      const a = at(l.a, u, edge);
      function stop(length: number) {
        const b = at(l.a, u, edge + sign * length);
        for (const [k, max] of [
          ["x", f.width],
          ["z", f.depth],
        ] as const) {
          const extra = radius * Math.sqrt(Math.max(0, 1 - u[k] * u[k]));
          if (
            Math.max(a[k], b[k]) + extra > max ||
            Math.min(a[k], b[k]) - extra < 0
          )
            return "Room edge";
        }
        const extra = radius * Math.sqrt(Math.max(0, 1 - u.y * u.y));
        if (Math.min(a.y, b.y) - extra < f.bottom) return "Floor";
        const item: Shell = { a, b, radius, role: "barrel", node: l.from };
        return other.find((w) => !clearMember(item, w))?.id;
      }
      let low = 0,
        high = cut;
      let reason = stop(high);
      if (!reason) return { ok: cut, stop: "Clear" };
      for (let n = 0; n < 26; n++) {
        const t = (low + high) / 2,
          hit = stop(t);
        if (hit) {
          reason = hit;
          high = t;
        } else low = t;
      }
      return { ok: low, stop: reason };
    }
    const a = room(-1),
      b = room(1);
    feeds.push({
      leg,
      cut,
      openings,
      fromStart: a.ok,
      fromEnd: b.ok,
      startStop: a.stop,
      endStop: b.stop,
    });
  }
  return feeds;
}
export const shortage = (f: Feed) => f.cut - Math.max(f.fromStart, f.fromEnd);

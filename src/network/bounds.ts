import { sizeRow } from "../data/fittings";
import { hubDepth } from "../route-fit";
import { norm, dist, v } from "../geom";
import { angles, bendInfo, rad } from "./geometry";
import type { Site, Report } from "./model";

// This is an inlet test, independent of branch search. In this library,
// the shortest 3" vertical first fitting is bounded below by either its
// whole turning projection, a through length, a lateral reach or a #102.
// The lateral of a #400/401 can't take a plumb inlet on a vertical host.
export function verticalBounds() {
  const bends = angles.map((a) => {
    const info = bendInfo(3, a);
    return { part: info.part, need: info.reach * (1 + Math.cos(rad * a)) };
  });
  // Minimum over the 3" through and branch seats of the actual supported rows.
  const through = [
    ["wye", "3"],
    ["wye-reducing", "3x2"],
    ["wye-reducing", "3x1.5"],
    ["san-tee", "3"],
    ["san-tee-reducing", "3x2"],
    ["san-tee-reducing", "3x1.5"],
  ].map(([id, key]) => {
    const row = sizeRow(id, key, "ABS")!;
    return (
      (row.run ?? (id === "san-tee-reducing" ? row.branch : row.runUp))! +
      2 * hubDepth[3]
    );
  });
  const lateral = ["3", "4x3"].map(
    (key) =>
      sizeRow(key === "3" ? "wye" : "wye-reducing", key, "ABS")!.branch! +
      hubDepth[3],
  );
  return [
    ...bends,
    { part: "102", need: sizeRow("increaser", "3x4", "ABS")!.overall! },
    { part: "through", need: Math.min(...through) },
    { part: "branch", need: Math.min(...lateral) },
  ];
}
export function bounds(site: Site, r: Report) {
  for (const p of site.sources) {
    if (!p.axis || p.vent) continue;
    const d = norm(p.axis);
    if (d.y >= 0 && Math.hypot(d.x, d.z) > 1e-7)
      r.blocked.push(
        p.id +
          " starts level or uphill. Any positive first straight on this fixed heading fails the drain grade.",
      );
    if (
      !site.nominalPitch &&
      p.size === 3 &&
      dist(d, v(0, -1, 0)) < 1e-9 &&
      Math.hypot(p.point.x - site.out.point.x, p.point.z - site.out.point.z) >
        1e-6
    ) {
      const min = Math.min(...verticalBounds().map((c) => c.need));
      const room = p.point.y - site.out.point.y;
      if (room < min - 1e-7)
        r.blocked.push(
          p.id +
            " has " +
            +room.toFixed(4) +
            "″ drop. Even the first 3″ fitting consumes at least " +
            min +
            "″ in this hub library. Check the inlet elevations.",
        );
    }
  }
  // Every gravity walk has horizontal development >= net plan distance.
  for (const p of site.sources)
    if (!p.vent) {
      const need =
        Math.hypot(p.point.x - site.out.point.x, p.point.z - site.out.point.z) /
        (site.allowEighth ? 96 : 48);
      if (need > p.point.y - site.out.point.y + 1e-7)
        r.blocked.push(
          p.id +
            " needs ≥" +
            need.toFixed(4) +
            "″ fall even on a direct plan line.",
        );
    }
  if (site.sources.length === 1) {
    const p = site.sources[0];
    if (
      !p.vent &&
      p.size === site.out.size &&
      p.axis &&
      site.out.axis &&
      dist(norm(p.axis), v(0, -1, 0)) < 1e-9 &&
      dist(norm(site.out.axis), v(0, -1, 0)) < 1e-9
    ) {
      const x = Math.hypot(
        p.point.x - site.out.point.x,
        p.point.z - site.out.point.z,
      );
      const min =
        (2 * Math.min(...angles.map((a) => bendInfo(p.size, a).reach)) +
          (site.extraGap ?? 0)) *
        Math.sin(22.5 * rad);
      if (x > 0 && x < min)
        r.notes.push(
          "First angled link needs ≥" +
            min.toFixed(4) +
            "″ sideways in this hub family. Two bends cannot land " +
            x.toFixed(3) +
            "″ away. A turn back is required.",
        );
    }
  }
  if (r.solutions.length && r.blocked.length)
    throw Error("Conflict between geometry and inlet bounds");
}

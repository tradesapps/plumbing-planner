import { elevationWindows } from "../grade";
import { dist, sub, angleDeg } from "../geom";
import { PIPE_OD, sizeRow } from "../data/fittings";
import type { Vec3 } from "../types";
import { parseFeet } from "../units";

export type Site = {
  width: number;
  depth: number;
  wcX: number;
  wcZ: number;
  sinkX: number;
  datumY: number;
  first: number;
  bottom: number;
  top: number;
  holes: { x: number; diameter: number }[];
  main: { x: number; z: number; y: number; length: number } | null;
};
export type Variant = "swap" | "side" | "opposite";
const wall = 1.75,
  grade = 0.25,
  grid = 16,
  trim = 2;
export const proxy: Site = {
  width: 112,
  depth: 96,
  wcX: 40,
  wcZ: 16,
  sinkX: 64,
  datumY: 17.5,
  first: 4,
  top: -0.75,
  bottom: -10,
  holes: [],
  main: null,
};

// Constrained input adapter for the saved horizontal-main comparison.
// Read authored dimensions only. Ignore all saved paths and solver choices.
export function fromSaved(data: unknown): Site {
  const j = (data as { job: Record<string, unknown> }).job;
  function inch(t: unknown) {
    const n = typeof t === "string" ? parseFeet(t) : null;
    if (n === null || !Number.isFinite(n))
      throw Error("Expected a feet/inches dimension");
    return 12 * n;
  }
  if (
    j.joistSpacingIn !== grid ||
    j.studSpacingIn !== grid ||
    j.joistKind !== "2x10" ||
    j.studKind !== "2x4" ||
    inch(j.studOffset) !== 0 ||
    j.drainOrientation !== "horizontal" ||
    j.drainDir !== "+Y" ||
    j.joistRun !== "perpendicular" ||
    j.slopeInPerFt !== grade ||
    j.drainSize !== 3 ||
    j.material !== "ABS"
  )
    throw Error("Unsupported comparison layout");
  const fs = j.fixtures as Record<string, unknown>[];
  const wc = fs.find((f) => f.kind === "water-closet"),
    sink = fs.find((f) => f.kind === "lavatory");
  if (
    !wc ||
    !sink ||
    wc.outlet !== "floor" ||
    sink.outlet !== "wall" ||
    inch(sink.y) !== 0 ||
    inch(wc.z) !== 0 ||
    inch(wc.x) !== inch(j.drainX)
  )
    throw Error("Expected aligned WC and front vanity");
  const offset = inch(j.joistOffset);
  const first = offset < 0 ? offset + Math.ceil(-offset / grid) * grid : offset;
  const top = -Number(j.subfloorLayerIn) * Number(j.subfloorLayers);
  const holes = (j.holes as Record<string, unknown>[])
    .filter((h) => h.member === "joist")
    .map((h) => ({
      x: first + (Number(h.which) - 1) * grid,
      diameter: Number(h.diameter),
    }));
  return {
    width: inch(j.wallLength),
    depth: inch(j.joistExtent),
    wcX: inch(wc.x),
    wcZ: inch(wc.y),
    sinkX: inch(sink.x),
    datumY: inch(sink.z),
    first,
    top,
    bottom: top - 9.25,
    holes,
    main: {
      x: inch(j.drainX),
      z: inch(j.drainY),
      y: top + inch(j.drainFromJoist),
      length: inch(j.drainLength),
    },
  };
}

type Plan = [number, number];
type Node = [number, number, string];
export type Point = Vec3 & { part: string };
const at = (x: number, z: number, y: number, part: string): Point => ({
  x,
  y,
  z,
  part,
});
const span = (a: Plan, b: Plan) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// Dimension a pitched sequence from one held end, then replay every point
// as a pin through the same range solver used on the sink.
function pitch(nodes: Node[], held: number, fromEnd = false): Point[] {
  const stations = [0];
  for (let i = 1; i < nodes.length; i++) {
    const [x, z] = nodes[i],
      [a, b] = nodes[i - 1];
    stations.push(stations[i - 1] + span([x, z], [a, b]));
  }
  const start =
    held + (fromEnd ? (stations[stations.length - 1] * grade) / 12 : 0);
  return nodes.map(([x, z, id], i) =>
    at(x, z, start - (stations[i] * grade) / 12, id),
  );
}

const row = (part: string, size: string) => sizeRow(part, size, "ABS")!;
const hb = (size: string) => row("eighth-bend", size).centerToEnd!;
const sweep = (size: string) => row("long-sweep", size).centerToEnd!;

// Hub mouths at nominal centerline intersections. 329 and 502 are
// separate DC-DWV pp.35 and 48 rows outside the small project catalog.
function take(part: string, size: "3" | "1.5", incoming: boolean) {
  if (part === "321") return hb(size);
  if (part === "304") return sweep(size);
  if (part === "329") return incoming ? 3 + 3 / 32 : 3 + 7 / 16;
  if (part === "601") return row("wye-reducing", "3x1.5").branch!;
  if (part === "502") return 4.75; // A, projected branch to center
  if (part === "400") return row("san-tee", size).branch!; // A on both branch and lower run
  if (part === "401") return 2.5; // p.37 ABS 3x3x1.5 branch A. Catalog B is vertical.
  throw Error("Missing takeoff for " + part);
}

function sections(points: Point[], size: "1.5" | "3", through = false) {
  const check = elevationWindows(
    points,
    grade,
    points.map((p) => ({ low: p.y, high: p.y })),
  );
  if (!check.ok) throw Error("Grade failed at " + check.section);
  return points.slice(1).map((b, i) => {
    const a = points[i];
    const run = Math.hypot(a.x - b.x, a.z - b.z),
      fall = a.y - b.y;
    if (!run && fall <= 0) throw Error("Bad drop");
    const angle = i ? angleDeg(sub(a, points[i - 1]), sub(b, a)) : null;
    const gap =
      through || ["flange", "trap"].includes(a.part) || b.part === "extend"
        ? null
        : dist(a, b) - take(a.part, size, false) - take(b.part, size, true);
    return {
      a,
      b,
      run,
      fall,
      slope: run ? (12 * fall) / run : null,
      gap,
      angle,
    };
  });
}

function joists(s: Site) {
  const out: number[] = [];
  for (let x = s.first; x <= s.width; x += grid) out.push(x);
  return out;
}
function closet(s: Site, swap: boolean) {
  const x = swap ? s.sinkX : s.wcX,
    z = s.wcZ,
    axis = s.wcX;
  const beams = joists(s);
  const crossings = beams
    .filter((j) => j > Math.min(x, axis) && j < Math.max(x, axis))
    .map((j) => ({
      x: j,
      opening: Math.max(
        0,
        ...s.holes.filter((h) => h.x === j).map((h) => h.diameter),
      ),
    }));
  const nodes: Node[] = [[x, z, "329"]];
  const reach = 3;
  let end: number;
  if (s.main) {
    // Turn back beyond the recorded near end, never through a joist.
    // Keep the transverse centerline close to the end. Extending
    // farther costs twice the extra run before the pinned main.
    if (swap)
      nodes.push(
        [x, 3 - reach, "321"],
        [x - 3, -reach, "321"],
        [axis + 3, -reach, "321"],
        [axis, 3 - reach, "321"],
      );
    nodes.push([axis, s.main.z, "extend"]);
    end = s.main.y;
  } else {
    if (swap) nodes.push([axis + 8, z, "321"], [axis, z - 8, "321"]);
    nodes.push([axis, wall, "400"]);
    end = swap ? s.bottom - 4 : -5.5;
  }
  const path = pitch(nodes, end, true);
  const points = [at(x, z, 0, "flange"), ...path];
  const flangeClear =
    Math.min(...beams.map((j) => Math.abs(j - x))) - 0.75 - 4.5 / 2;
  const hubBelowDeck = s.top - (path[0].y + take("329", "3", true));
  return {
    points,
    legs: sections(points, "3"),
    crossings,
    flangeClear,
    hubBelowDeck,
    // Upper bound for keeping the 329 mouth below the subfloor,
    // with both turn centers at the same distance past the joists.
    maxEndRun: swap && s.main ? reach + (hubBelowDeck * 6) / grade : null,
  };
}

function vanity(s: Site, k: Variant) {
  const rear = s.depth - wall;
  const x = s.wcX,
    station = s.sinkX;
  const m = s.main;
  const mainHeight = (z: number) => m!.y - ((z - m!.z) * grade) / 12;
  // Move a 12-inch arm around a stud with a pair of 45s. Points are
  // virtual intersections. The entry is where the arm reaches wall CL.
  const arm: Node[] = [];
  if (k === "swap") {
    arm.push([x, wall + 12, "trap"]);
    if (m)
      arm.push(
        [x, wall + 9, "321"],
        [x - 4, wall + 5, "321"],
        [x - 4, wall, "400"],
      );
    else arm.push([x, wall, "401"]);
  } else if (k === "side") {
    arm.push(
      [wall + 12, station, "trap"],
      [wall + 9, station, "321"],
      [wall + 5, station - 4, "321"],
      [wall, station - 4, "400"],
    );
  } else if (m) {
    // Turn 90 degrees in plan with two 45s and enter the tee from the side.
    arm.push(
      [station, rear - 12, "trap"],
      [station, rear - 6, "321"],
      [station - 6, rear, "321"],
      [x, rear, "400"],
    );
  } else {
    arm.push(
      [station, rear - 12, "trap"],
      [station, rear - 9, "321"],
      [station - 4, rear - 5, "321"],
      [station - 4, rear, "400"],
    );
  }
  // Saved datum is the wall outlet. Proxy datum is the trap.
  const toWall = k === "opposite" && m ? arm.length - 2 : arm.length - 1;
  const points = m
    ? pitch(arm.slice(0, toWall + 1), s.datumY, true)
    : pitch(arm, s.datumY);
  if (m && toWall + 1 < arm.length)
    points.push(...pitch(arm.slice(toWall), s.datumY).slice(1));
  const entry = points[toWall];
  const tee = points[points.length - 1];
  const upper: Node[] = [];
  const st = station - 4;
  if (k === "side" && m) {
    upper.push(
      [wall, st, "304"],
      [wall, rear - trim, "321"],
      [wall + trim, rear, "321"],
      [x, rear, "304"],
    );
  } else if (!m && k !== "swap") {
    if (k === "opposite")
      upper.push(
        [st, rear, "304"],
        [wall + trim, rear, "321"],
        [wall, rear - trim, "321"],
      );
    else upper.push([wall, st, "304"]);
    upper.push(
      [wall, wall + trim, "321"],
      [wall + trim, wall, "321"],
      [x, wall, "401"],
    );
  }
  if (upper.length) points.push(...pitch(upper, 12));
  if (m && k !== "swap") points.push(at(x, rear, mainHeight(rear), "502"));
  if (m && k === "swap") {
    const stationZ = m.z + 24;
    points.push(
      ...pitch(
        [
          [x - 4, wall, "304"],
          [x - 4, stationZ - 4, "321"],
          [x, stationZ, "601"],
        ],
        mainHeight(stationZ),
        true,
      ),
    );
  }
  const legs = sections(points, "1.5");
  const bores: { x: number; z: number; y: number; gap: number }[] = [];
  for (const { a, b, run, slope } of legs) {
    if (!run || a.y < 0 || b.y < 0) continue;
    const axis = a.x === b.x ? "z" : a.z === b.z ? "x" : null;
    if (!axis) continue;
    const other = axis === "x" ? "z" : "x";
    if (![wall, rear].includes(a[other])) continue;
    for (let t = grid; t < Math.max(a[axis], b[axis]); t += grid) {
      if (t <= Math.min(a[axis], b[axis])) continue;
      const q = (t - a[axis]) / (b[axis] - a[axis]);
      const g = slope! / 12;
      const gap =
        (2.0625 - (PIPE_OD[1.5] + 0.125) * Math.hypot(1, g) - 1.5 * g) / 2;
      bores.push({
        x: a.x + q * (b.x - a.x),
        z: a.z + q * (b.z - a.z),
        y: a.y + q * (b.y - a.y),
        gap,
      });
    }
  }
  // Inner framing face is a projection along the last straight into the wall.
  const previous = points[toWall - 1];
  const scale =
    wall /
    Math.max(Math.abs(previous.x - entry.x), Math.abs(previous.z - entry.z));
  const faceY = entry.y + (previous.y - entry.y) * scale;
  const face = at(
    entry.x + (previous.x - entry.x) * scale,
    entry.z + (previous.z - entry.z) * scale,
    faceY,
    "face",
  );
  const tightestBore = bores.length
    ? Math.min(...bores.map((b) => b.gap))
    : null;
  return { points, legs, entry, face, faceY, tee, bores, tightestBore };
}

export function forecast(s: Site, k: Variant) {
  if (
    ![
      s.width,
      s.depth,
      s.first,
      s.wcX,
      s.wcZ,
      s.sinkX,
      s.datumY,
      s.top,
      s.bottom,
    ].every(Number.isFinite) ||
    s.width <= 0 ||
    s.depth <= 0 ||
    s.width > 1200 ||
    s.depth > 1200 ||
    s.first < 0 ||
    s.first >= grid ||
    s.wcZ <= 8 + wall ||
    s.sinkX <= s.wcX + 8 ||
    s.wcX < 12 ||
    s.sinkX >= s.width ||
    s.sinkX >= s.depth - 12 ||
    s.datumY <= 12.5 ||
    s.top <= s.bottom
  )
    throw Error("Outside the forecast template");
  if (
    s.main &&
    (s.main.x !== s.wcX ||
      s.main.z <= s.wcZ ||
      s.main.z + s.main.length < Math.max(s.depth, s.main.z + 24) ||
      s.depth - wall <= s.main.z ||
      s.sinkX - s.wcX < 10 ||
      s.sinkX >= s.depth - 16)
  )
    throw Error("Outside the forecast template");
  const wc = closet(s, k === "swap"),
    lav = vanity(s, k);
  const m = s.main;
  const join = lav.points[lav.points.length - 1];
  const main = m
    ? sections(
        [
          at(m.x, m.z, m.y, "main"),
          join,
          at(m.x, m.z + m.length, m.y - m.length / 48, "main end"),
        ],
        "3",
        true,
      )
    : sections([join, wc.points[wc.points.length - 1]], "3", true);
  // An end-around or a soffit is conditional even if grade closes.
  // The envelope data below refer to bare pipe, never a fitting shell.
  const wcPlan = wc.legs.reduce((n, l) => n + l.run, 0);
  const outside = Math.max(0, ...wc.points.map((p) => -p.z));
  const below = Math.max(
    0,
    ...wc.points.slice(1).map((p) => s.bottom - (p.y - PIPE_OD[3] / 2)),
  );
  const armRun = lav.legs
    .slice(0, lav.points.indexOf(lav.tee))
    .reduce((n, l) => n + l.run, 0);
  return {
    key: k,
    site: s,
    beams: joists(s),
    wc,
    lav,
    main,
    wcPlan,
    armRun,
    outside,
    below,
  };
}

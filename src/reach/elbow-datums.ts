import families from "../../docs/reach/bim.json";
import { DEPTH, MAX_GAP, leg, RAD } from "./model";

export type Model = "321" | "324";
export type Point = [number, number]; // forward, sideways (inches)
export const marks = [
  "Inlet face",
  "Inlet stop",
  "First intersection",
  "Cut start",
  "First inner face",
  "Second inner face",
  "Cut end",
  "Last intersection",
  "Outlet stop",
  "Outlet face",
];
export const minimumCut = 2 * DEPTH;
export const maximumCut = minimumCut + MAX_GAP;

// Deliberately isolated from the solver. Both sources use the catalog
// interpretation of A here. This does not evaluate native family constraints.
function construct(angle: number, cut: number, depth: number, a: number) {
  const f = a + depth;
  const u: Point = [Math.cos(angle * RAD), Math.sin(angle * RAD)];
  const at = (s: number): Point => [f + u[0] * s, u[1] * s];
  const [x, y] = at(2 * a + cut);
  const points: Point[] = [
    [0, 0],
    [depth, 0],
    [f, 0],
    at(a),
    at(f),
    at(a + cut - depth),
    at(a + cut),
    [x, y],
    [x + a, y],
    [x + f, y],
  ];
  const ticks = [0, 1, 3, 4, 5, 6, 8, 9].map((i) => {
    const [cx, cy] = points[i];
    const [dx, dy] = i >= 3 && i <= 6 ? u : [1, 0];
    const face = [0, 4, 5, 9].includes(i);
    // Tick lengths serve as symbols only. No outer profile is implied.
    const end = (t: number): Point => [cx - t * dy, cy + t * dx];
    const r = face ? 0.4 : 0.2;
    return { face, start: end(-r), end: end(r) };
  });
  return {
    points,
    ticks,
    a,
    depth,
    f,
    gap: cut - 2 * depth,
    forward: x + f,
    side: y,
  };
}

export function compareDatums(model: Model, cut: number) {
  const family = families.find((row) => row.model === model);
  const angle = model === "321" ? 45 : 22.5;
  if (!family || family.savedAngleDegrees !== angle)
    throw Error("Check the elbow family.");
  const { HL, A } = family.inches;
  if (
    !Number.isFinite(cut) ||
    cut < Math.max(minimumCut, 2 * HL) ||
    cut > maximumCut
  )
    throw Error(
      `Full cut must be ${Math.max(minimumCut, 2 * HL)}″ to ${maximumCut}″.`,
    );
  const catalog = construct(angle, cut, DEPTH, leg(angle) - DEPTH);
  const table = construct(angle, cut, HL, A);
  return { model, angle, cut, catalog, table };
}

export type Comparison = ReturnType<typeof compareDatums>;

// Model space, 1 drawing unit = 1 inch. Split the centerlines at each datum
// for endpoint snaps. The two layer names identify the input sources.
export function elbowDXF(data: Comparison) {
  const codes: (string | number)[] = [];
  const add = (...pairs: (string | number)[]) => codes.push(...pairs);
  const layers = { "0": 7, CATALOG: 4, TABLE: 30, NOTES: 7 };
  let id = 32;
  const handle = () => (id++).toString(16).toUpperCase();
  const section = (name: string) => add(0, "SECTION", 2, name);
  section("HEADER");
  add(
    9,
    "$ACADVER",
    1,
    "AC1015",
    9,
    "$INSUNITS",
    70,
    1,
    9,
    "$MEASUREMENT",
    70,
    0,
    9,
    "$HANDSEED",
    5,
    "100",
    0,
    "ENDSEC",
  );
  section("TABLES");
  add(
    0,
    "TABLE",
    2,
    "LAYER",
    5,
    "2",
    100,
    "AcDbSymbolTable",
    70,
    Object.keys(layers).length,
  );
  for (const [layer, color] of Object.entries(layers))
    add(
      0,
      "LAYER",
      5,
      handle(),
      330,
      "2",
      100,
      "AcDbSymbolTableRecord",
      100,
      "AcDbLayerTableRecord",
      2,
      layer,
      70,
      0,
      62,
      color,
      6,
      "CONTINUOUS",
    );
  add(0, "ENDTAB", 0, "ENDSEC");
  section("ENTITIES");
  function entity(kind: string, layer: string) {
    add(0, kind, 5, handle(), 100, "AcDbEntity", 8, layer);
  }
  function line(layer: string, [x, y]: Point, [xx, yy]: Point) {
    if (Math.hypot(x - xx, y - yy) < 1e-12) return;
    entity("LINE", layer);
    add(100, "AcDbLine", 10, x, 20, y, 30, 0, 11, xx, 21, yy, 31, 0);
  }
  for (const source of ["catalog", "table"] as const) {
    const layer = source.toUpperCase();
    const { points, ticks } = data[source];
    points.slice(1).forEach((p, i) => line(layer, points[i], p));
    for (const tick of ticks) line(layer, tick.start, tick.end);
  }
  [
    `2 in ABS ${data.model} x 2   /   ${data.angle} deg   /   ${data.cut} in cut   /   full seats`,
    "X forward, Y sideways in inches. Long marks = faces. Short marks = stops.",
    "CATALOG = DC-DWV. TABLE = Revit lookup hypothesis. Nominal axes only.",
  ].forEach((note, i) => {
    entity("TEXT", "NOTES");
    add(
      100,
      "AcDbText",
      10,
      0,
      20,
      -0.9 - i * 0.25,
      30,
      0,
      40,
      0.13,
      1,
      note,
      100,
      "AcDbText",
    );
  });
  add(0, "ENDSEC", 0, "EOF");
  return codes.join("\r\n") + "\r\n";
}

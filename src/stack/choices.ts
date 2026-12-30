import {
  layout,
  review,
  held,
  matching,
  section,
  type Chain,
  type Cut,
  type Pitch,
} from "./section";
import { type Source } from "./parts";
import { split, validSplit, replaySplit, type Split } from "./access";
import {
  bodyMargin,
  reference,
  holes,
  spans,
  stations,
  type Jig,
} from "./studs";
export type Setup = {
  source: Source;
  pitch: Pitch;
  jig: Jig;
  connector: number;
  plumb: boolean;
};
export const basic: Setup = {
  source: "print",
  pitch: matching,
  jig: reference,
  connector: 2,
  plumb: false,
};
export const names = {
  link: "Stack link",
  vanity: "Vanity arm",
  upstream: "Trap to wye",
  downstream: "Wye to stack",
  diagonal: "Cleanout bridge",
  riser: "Riser",
  top: "Upper stack",
  bottom: "Base pipe",
};
export type Piece = keyof typeof names;
export type Pin = { id: Piece; pipe: Cut };
export const pipe = (c: Chain, r: Split, id: Piece) =>
  id === "upstream" ||
  id === "downstream" ||
  id === "diagonal" ||
  id === "riser"
    ? r[id]
    : c.cuts[id];
export const atStation = (c: Chain, s: Setup, x: number) =>
  split(c, x, s.connector, 7);
export function assess(s: Setup, stackX: number, pin?: Pin, desired?: number) {
  const c = layout(
    { ...section, stackX },
    { source: s.source, pitch: s.pitch },
  );
  const reasons = review(c);
  const band = stations(c, s.connector, 7);
  const bores = holes(c, s.jig);
  const margin = bodyMargin(c);
  const mid = (band.min + band.max) / 2;
  const center = band.empty ? 20 : mid;
  // Every endpoint on a translating component is affine in the
  // wye position. Recover the required station from its moving end.
  let x = desired ?? center;
  let forced = false;
  if (pin) {
    const first = pipe(c, atStation(c, s, center), pin.id);
    const second = pipe(c, atStation(c, s, center + 1), pin.id);
    for (const k of ["a", "b"] as const) {
      const rate = second[k].x - first[k].x;
      if (Math.abs(rate) > 0.5) {
        x = center + (pin.pipe[k].x - first[k].x) / rate;
        forced = true;
        break;
      }
    }
  }
  const r = atStation(c, s, x);
  const checked = replaySplit(c, r);
  const matches = !pin || held(pin.pipe, pipe(c, r, pin.id));
  if (!matches) reasons.push("Held ends would move");
  if (!validSplit(r)) reasons.push("Insufficient space for sockets");
  if (checked.error > 1e-8 && checked.aligned) reasons.push("Replay mismatch");
  if (s.plumb && Math.abs(checked.offPlumb) > 1e-8) reasons.push("Riser leans");
  const wood = bores.find((o) => o.status === "wood");
  if (wood) reasons.push("Pipe touches wood at stud " + (wood.i + 1));
  const tight =
    margin < 0 || band.empty || x < band.min - 1e-8 || x > band.max + 1e-8;
  const status: "blocked" | "unverified" | "allowance" | "nominal" =
    reasons.length
      ? "blocked"
      : tight
        ? "unverified"
        : bores.some((o) => o.status === "allowance")
          ? "allowance"
          : "nominal";
  const movable = matches && !forced && !band.empty;
  return {
    s,
    c,
    r,
    checked,
    bores,
    band,
    reasons,
    margin,
    forced,
    matches,
    movable,
    status,
    x,
    stackX,
  };
}
export type Trial = ReturnType<typeof assess>;
export function options(s: Setup, pin?: Pin) {
  return spans.map((x) => assess(s, x, pin));
}
export function lock(t: Trial, id: Piece): Pin {
  const p = pipe(t.c, t.r, id);
  return { id, pipe: { ...p, a: p.a.clone(), b: p.b.clone() } };
}

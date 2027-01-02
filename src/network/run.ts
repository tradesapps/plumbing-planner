import tight from "./tight.json";
import { v } from "../geom";
import { fitRoom, bathroom, customRoom } from "./bath";
import { solve } from "./search";
import { collector, crossing, obstruction, offset } from "./sites";
import type { Report, Site, Options, Wood } from "./model";
import type { Size } from "../forecast/junction-sizes";

type Raw = { point: number[]; axis: null | number[]; size: Size };
export type Intake = {
  sources: { terminal: Raw; service: "drain" | "vent" }[];
  receiver: Raw;
  obstacles: { kind: Wood["kind"]; min: number[]; max: number[] }[];
};
function vec(p: number[]) {
  if (p.length !== 3 || p.some((n) => !Number.isFinite(n)))
    throw Error("Expected XYZ inches");
  return v(p[0], p[1], p[2]);
}
function port(p: Raw, id: string) {
  return {
    point: vec(p.point),
    id,
    size: p.size,
    axis: p.axis ? vec(p.axis) : undefined,
  };
}
// Only terminal fields and the obstacle bounds cross this boundary.
export function intake(input: Intake): Site {
  return {
    sources: input.sources.map((s, i) => ({
      ...port(s.terminal, "P" + (i + 1)),
      vent: s.service === "vent",
    })),
    out: port(input.receiver, "Out"),
    wood: input.obstacles.map((w, i) => ({
      id: "W" + (i + 1),
      kind: w.kind,
      min: vec(w.min),
      max: vec(w.max),
    })),
  };
}
export type Packet = {
  id: string;
  site: Site;
  options: Options;
  result: Report;
};
export function run(id: string, site: Site, options: Options = {}): Packet {
  const result = site.sources.some((p) => p.fixture === "stack")
    ? fitRoom(site)
    : solve(site, options);
  return { id, site, options, result };
}
export function challenge(step: number) {
  return run(step === 2 ? "refine" : "tight", structuredClone(tight) as Site, {
    step,
    maxBends: 2,
    beam: 16,
    work: 3000,
  });
}
export const samples = {
  upper: () => run("upper", customRoom("opposite", 8, 40, 24, 64, true, true)),
  design: () => run("design", customRoom("opposite", 8, 40, 24, 64, true)),
  tight: () => challenge(15),
  refine: () => challenge(2),
  side: () => run("side", bathroom("side")),
  swap: () => run("swap", bathroom("swap")),
  opposite: () => run("opposite", bathroom("opposite")),
  phase: () => run("phase", bathroom("opposite", 8)),
  collector: () => run("collector", collector(), { maxBends: 0 }),
  post: () => run("post", obstruction(), { maxBends: 0 }),
  offset: () => run("offset", offset()),
  pair: () => run("pair", offset(2)),
  joists: () => run("joists", crossing(), { maxBends: 0 }),
  limit: () => run("limit", collector(), { maxBends: 0, work: 1 }),
};
export type Sample = keyof typeof samples;

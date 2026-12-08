import { formatFtIn, formatSlope } from "./geom";
import type { FixtureInput, JobInput } from "./job";
import type { FixtureKind } from "./types";
import { parseFeet } from "./units";

const FIXTURE_NAME: Record<FixtureKind, string> = {
  lavatory: "Lavatory",
  "water-closet": "Water closet",
  "clothes-washer": "Clothes washer",
  bathtub: "Bathtub",
  "kitchen-sink": "Kitchen sink",
  shower: "Shower",
  "floor-drain": "Floor drain",
};

function wholeOrFt(raw: string): string {
  const n = parseFeet(raw);
  if (n === null) return raw.trim() || "?";
  if (Math.abs(n - Math.round(n)) < 1e-6) return `${Math.round(n)} ft`;
  return formatFtIn(n * 12);
}

function offsetText(raw: string): string {
  const n = parseFeet(raw);
  if (n === null) return raw.trim() || "?";
  if (Math.abs(n) < 1e-6) return "0";
  return formatFtIn(n * 12);
}

/** Decimal feet with a prime, rounded to a tenth: 2'7" becomes 2.6'. */
export function feetMark(raw: string): string {
  const n = parseFeet(raw);
  if (n === null) return "?";
  const rounded = Math.round(n * 10) / 10;
  const text = Math.abs(rounded - Math.round(rounded)) < 1e-9 ? String(Math.round(rounded)) : rounded.toFixed(1);
  return `${text}'`;
}

export function wallSummary(job: JobInput): string {
  const bearing = job.bearing ? "bearing" : "non-bearing";
  return `Wall: ${wholeOrFt(job.wallLength)} along +X, ${job.studKind} @ ${job.studSpacingIn}", offset ${offsetText(job.studOffset)}, ${wholeOrFt(job.wallHeight)}, ${bearing}`;
}

export function joistSummary(job: JobInput): string {
  const dir = job.joistRun === "parallel" ? "parallel to the wall" : "perpendicular to the wall";
  const layers = job.subfloorLayers ?? 1;
  const layer = job.subfloorLayerIn ?? 0.75;
  const total = layers * layer;
  const subfloor = layers === 1 ? `${trimInches(layer)}" subfloor` : `${layers} × ${trimInches(layer)}" subfloor (${trimInches(total)}")`;
  return `Floor joists: ${dir}, ${job.joistKind} @ ${job.joistSpacingIn}", offset ${offsetText(job.joistOffset)}, extent ${wholeOrFt(job.joistExtent)}, ${subfloor}`;
}

function trimInches(value: number): string {
  const rounded = Math.round(value * 1000) / 1000;
  return String(rounded);
}

export function drainSummary(job: JobInput): string {
  if (job.drainOrientation === "vertical") {
    return `Main drain: ${job.drainSize}" vertical at (${feetMark(job.drainX)}, ${feetMark(job.drainY)}), ${feetMark(job.drainBottomZ)} to ${feetMark(job.drainTopZ)}`;
  }
  const elevation = job.drainFromJoist?.trim() ? `${job.drainFromJoist} from the joist top` : feetMark(job.drainZ);
  return `Main drain: ${job.drainSize}" ${formatSlope(job.slopeInPerFt)} toward ${job.drainDir} from (${feetMark(job.drainX)}, ${feetMark(job.drainY)}, ${elevation}), ${wholeOrFt(job.drainLength)}`;
}

export function ventSummary(job: JobInput): string {
  return `Air stack: ${job.ventSize}" at (${feetMark(job.ventX)}, ${feetMark(job.ventY)})`;
}

export function codeSummary(job: JobInput): string {
  const profile = job.profile === "upc-wa" ? "Washington UPC 2021" : "IRC / IPC";
  const catalog = job.catalogFittings === true ? ", Charlotte catalog fittings" : "";
  return `Code profile: ${profile}, ${formatSlope(job.slopeInPerFt)}, ${job.material}${catalog}`;
}

export function autosaveSummary(job: JobInput): string {
  if (job.autosaveSeconds === null) return "Autosave: off";
  return `Autosave: every ${job.autosaveSeconds} seconds`;
}

export function jobSummary(job: JobInput): string {
  return `Job: ${job.name.trim() || "Untitled"}`;
}

export function constraintsSummary(job: JobInput): string {
  const constraints = job.constraints;
  const joist = constraints?.allowJoistPenetrations ? "joist penetrations on" : "joist penetrations off";
  const stud = constraints?.allowStudPenetrations === false ? "stud penetrations off" : "stud penetrations on";
  const bend = constraints?.allowSixteenthBends ? "22.5° fittings on" : "22.5° fittings off";
  const bump = constraints?.allowBumpOut ? "bump-out on" : "bump-out off";
  const clearance = constraints?.minHoleClearanceAbovePlateIn ?? 2;
  return `Constraints: ${joist}, ${stud}, ${bend}, ${bump}, ${clearance}" above the plate`;
}

const SECTION_TITLE: Record<string, string> = {
  job: "Job",
  wall: "Wall",
  joists: "Floor joists",
  drain: "Main drain",
  vent: "Air stack",
  constraints: "Constraints",
  openings: "Existing holes",
  fixtures: "Fixtures",
  code: "Code profile",
  autosave: "Autosave",
};

/** Plain title used while a card is expanded. */
export function sectionTitle(id: string): string {
  return SECTION_TITLE[id] ?? "Section";
}

export function fixtureTitle(fixture: FixtureInput): string {
  return FIXTURE_NAME[fixture.kind] ?? fixture.kind;
}

/** Expanded cards show the title. Collapsed cards show the one-line summary. */
export function headingText(open: boolean, title: string, summary: string): string {
  return open ? title : summary;
}

export function fixtureSummary(fixture: FixtureInput): string {
  const name = FIXTURE_NAME[fixture.kind] ?? fixture.kind;
  const joist =
    fixture.joistPenetrations === "allow" ? ", joist penetrations on" : fixture.joistPenetrations === "deny" ? ", joist penetrations off" : "";
  return `${name} at (${feetMark(fixture.x)}, ${feetMark(fixture.y)}, ${feetMark(fixture.z)})${joist}`;
}

export function holeSummary(hole: { member: string; which: string; x: string; y: string; z: string; diameter: string }): string {
  const member = hole.member === "bottom-plate" ? "Bottom plate" : hole.member === "top-plate" ? "Top plate" : hole.member === "subfloor" ? "Subfloor" : hole.member === "joist" ? "Joist" : "Stud";
  const which = hole.which.trim() ? ` ${hole.which.trim()}` : "";
  return `${member}${which}, ${hole.diameter || "?"}" at (${feetMark(hole.x)}, ${feetMark(hole.y)}, ${feetMark(hole.z)})`;
}

export function sectionSummary(id: string, job: JobInput): string {
  if (id === "wall") return wallSummary(job);
  if (id === "joists") return joistSummary(job);
  if (id === "drain") return drainSummary(job);
  if (id === "vent") return ventSummary(job);
  if (id === "code") return codeSummary(job);
  if (id === "autosave") return autosaveSummary(job);
  if (id === "constraints") return constraintsSummary(job);
  if (id === "openings") {
    const count = job.holes?.length ?? 0;
    return count === 1 ? "Existing holes: 1" : `Existing holes: ${count}`;
  }
  if (id === "fixtures") {
    const count = job.fixtures.length;
    return count === 1 ? "Fixtures: 1" : `Fixtures: ${count}`;
  }
  return jobSummary(job);
}

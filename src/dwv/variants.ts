import type { JobInput } from "../job";
import { parseFeet } from "../units";

/** Seeded wall, joist, and fixture swaps. The water closet stays on the main's joist bay. */
export function wallVariants(base: JobInput, count = 20): { name: string; job: JobInput }[] {
  const out: { name: string; job: JobInput }[] = [];
  for (let index = 0; index < count; index++) {
    const rand = mulberry(index + 1);
    const job = structuredClone(base);
    const joist = [-4, -2, 0, 2, 4][Math.floor(rand() * 5)];
    const stud = [-2, 0, 2][Math.floor(rand() * 3)];
    job.joistOffset = shiftInches(job.joistOffset, joist);
    job.studOffset = shiftInches(job.studOffset || "0", stud);
    // The measured holes are indexed to the 16" joists. A 12" grid parks the 2.25" hole on a drain.
    job.joistSpacingIn = rand() < 0.5 ? 16 : 19.2;
    const closet = job.fixtures.find((fixture) => fixture.kind === "water-closet");
    const wallLen = inchesOf(job.wallLength);
    const moved: string[] = [];
    for (const fixture of job.fixtures) {
      if (fixture.kind === "water-closet") continue;
      const span = fixture.kind === "shower" || fixture.kind === "bathtub" ? 22 : fixture.kind === "lavatory" ? 16 : 14;
      const choices = [-span, -Math.round(span * 0.55), Math.round(span * 0.55), span];
      const delta = choices[Math.floor(rand() * choices.length)];
      const next = Math.min(wallLen - 8, Math.max(8, inchesOf(fixture.x) + delta));
      fixture.x = formatInches(next);
      if (fixture.outlet !== "wall") {
        const depth = [-8, -4, 6, 10][Math.floor(rand() * 4)];
        fixture.z = formatInches(Math.max(0, inchesOf(fixture.z) + depth));
      }
      moved.push(`${fixture.kind.slice(0, 3)}${delta > 0 ? "+" : ""}${delta}`);
    }
    if (closet) job.drainX = closet.x;
    repairFraming(job);
    const roll = rand();
    if (roll < 0.45) {
      const shower = job.fixtures.find((fixture) => fixture.kind === "shower");
      if (shower) shower.kind = "bathtub";
    }
    job.name = `variant ${index + 1}`;
    out.push({
      name: `v${index + 1} j${joist} s${stud} sp${job.joistSpacingIn} ${moved.join(" ")}`,
      job,
    });
  }
  return out;
}

/**
 * A joist through the existing main, or a fixture outlet inside a stud or joist, is not a routable wall.
 * Shift the grid until the main sits in a bay, and nudge the outlet into that bay.
 */
function repairFraming(job: JobInput): void {
  const wallLen = inchesOf(job.wallLength);
  const mainX = inchesOf(job.drainX);
  const spacing = job.joistSpacingIn > 0 ? job.joistSpacingIn : 16;
  const offset = inchesOf(job.joistOffset);
  // The tie fitting's hub reaches several inches along the main. A joist inside that
  // reach is bored at the hub diameter, and the existing 2.5" holes cannot take it.
  const need = 6;
  let best = offset;
  let bestGap = gapTo(gridCenters(offset, spacing, wallLen), mainX);
  if (bestGap < need) {
    for (let delta = -spacing / 2; delta <= spacing / 2 + 1e-6; delta += 0.5) {
      const gap = gapTo(gridCenters(offset + delta, spacing, wallLen), mainX);
      if (gap > bestGap) {
        bestGap = gap;
        best = offset + delta;
      }
    }
    job.joistOffset = formatInches(best);
  }
  const studSpacing = job.studSpacingIn > 0 ? job.studSpacingIn : 16;
  // The stack tie's hub reaches back along the vent. A stud inside that reach is bored at 3", which does not fit a 3.5" stud.
  // Thomas's wall keeps the nearest stud 4" from the stack and the bore stays the barrel.
  const stackX = inchesOf(job.ventX || job.drainX);
  const studNeed = 4;
  let studOffset = inchesOf(job.studOffset || "0");
  const studGap = gapTo(gridCenters(studOffset, studSpacing, wallLen), stackX);
  if (studGap < studNeed) {
    let bestStud = studOffset;
    let bestAbs = Infinity;
    for (let delta = -studSpacing / 2; delta <= studSpacing / 2 + 1e-6; delta += 0.5) {
      const gap = gapTo(gridCenters(studOffset + delta, studSpacing, wallLen), stackX);
      if (gap + 1e-6 < studNeed) continue;
      if (Math.abs(delta) < bestAbs) {
        bestAbs = Math.abs(delta);
        bestStud = studOffset + delta;
      }
    }
    if (bestAbs < Infinity) {
      studOffset = bestStud;
      job.studOffset = formatInches(studOffset);
    }
  }
  const studs = gridCenters(studOffset, studSpacing, wallLen);
  const joists = gridCenters(inchesOf(job.joistOffset), spacing, wallLen);
  const closet = job.fixtures.find((fixture) => fixture.kind === "water-closet");
  for (const fixture of job.fixtures) {
    if (fixture.kind === "water-closet") continue;
    let x = inchesOf(fixture.x);
    // A 2" pipe body reaches past a member center. An outlet closer than that sits in the framing.
    const clear = 0.75 + 1.2 + 0.25;
    const studHit = fixture.outlet === "wall" ? studs.find((center) => Math.abs(center - x) < clear) : undefined;
    const joistHit = joists.find((center) => Math.abs(center - x) < clear);
    const hit = studHit ?? joistHit;
    if (hit === undefined) continue;
    const blocked = (at: number) =>
      (fixture.outlet === "wall" && studs.some((center) => Math.abs(center - at) < clear)) ||
      joists.some((center) => Math.abs(center - at) < clear);
    const grid = (studHit !== undefined ? studs : joists).slice().sort((a, b) => a - b);
    const prev = grid.filter((center) => center < hit).pop();
    const next = grid.find((center) => center > hit);
    const left = prev === undefined ? hit - spacing : (prev + hit) / 2;
    const right = next === undefined ? hit + spacing : (hit + next) / 2;
    const clearance = Math.max(clear, 0.75 + 2);
    const candidate = (bay: number, side: number) =>
      Math.min(wallLen - 2, Math.max(2, side < hit ? Math.min(bay, hit - clearance) : Math.max(bay, hit + clearance)));
    const options = [candidate(left, left), candidate(right, right)].sort((a, b) => Math.abs(a - x) - Math.abs(b - x));
    const nudged = options.find((at) => !blocked(at)) ?? options[0];
    fixture.x = formatInches(nudged);
    if (closet && fixture.id === closet.id) job.drainX = fixture.x;
  }
  separateWallFixtures(job, studs, joists);
}

/**
 * Two wall outlets in one stud bay, or an outlet inside the stack hub, cannot be piped.
 * Slide the later fixture into the nearest open bay. A wall that already clears is left alone.
 */
function separateWallFixtures(job: JobInput, studs: number[], joists: number[]): void {
  const wallLen = inchesOf(job.wallLength);
  const spacing = job.studSpacingIn > 0 ? job.studSpacingIn : 16;
  const stackX = inchesOf(job.ventX || job.drainX);
  const memberClear = 0.75 + 1.2 + 0.25;
  const neighbor = Math.max(spacing - 1.5, 12);
  const stackKeep = 9;
  const taken: number[] = [];
  for (const fixture of job.fixtures) {
    if (fixture.outlet !== "wall" || fixture.kind === "water-closet") continue;
    const home = inchesOf(fixture.x);
    const blocked = (at: number) =>
      at < 8 ||
      at > wallLen - 8 ||
      Math.abs(at - stackX) < stackKeep ||
      taken.some((other) => Math.abs(other - at) < neighbor) ||
      studs.some((center) => Math.abs(center - at) < memberClear) ||
      joists.some((center) => Math.abs(center - at) < memberClear);
    if (!blocked(home)) {
      taken.push(home);
      continue;
    }
    let best = home;
    let bestDist = Infinity;
    for (let at = 8; at <= wallLen - 8; at += 0.5) {
      if (blocked(at)) continue;
      const gap = Math.abs(at - home);
      if (gap < bestDist) {
        bestDist = gap;
        best = at;
      }
    }
    fixture.x = formatInches(best);
    taken.push(best);
  }
}

function inchesOf(value: string): number {
  return (parseFeet(value) ?? 0) * 12;
}

function gridCenters(offsetIn: number, spacingIn: number, lengthIn: number): number[] {
  const spacing = spacingIn > 0 ? spacingIn : 16;
  let first = offsetIn;
  if (first < -1e-6) {
    const steps = Math.ceil((0 - first) / spacing - 1e-9);
    first += steps * spacing;
  }
  const out: number[] = [];
  for (let at = first; at <= lengthIn + 1e-6; at += spacing) out.push(at);
  return out;
}

function gapTo(centers: number[], at: number): number {
  if (!centers.length) return Infinity;
  return Math.min(...centers.map((center) => Math.abs(center - at)));
}

function formatInches(inches: number): string {
  const sign = inches < 0 ? "-" : "";
  return `${sign}${Math.abs(Math.round(inches * 100) / 100)}"`;
}

function shiftInches(value: string, deltaIn: number): string {
  // parseFeet returns feet. The variant deltas are inches: a 2" joist move, not a 2' one.
  const inches = (parseFeet(value) ?? 0) * 12 + deltaIn;
  const sign = inches < 0 ? "-" : "";
  return `${sign}${Math.abs(Math.round(inches * 100) / 100)}"`;
}

function mulberry(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

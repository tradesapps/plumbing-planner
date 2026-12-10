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
    job.joistSpacingIn = [12, 16, 19.2][Math.floor(rand() * 3)];
    const closet = job.fixtures.find((fixture) => fixture.kind === "water-closet");
    if (closet) job.drainX = closet.x;
    const roll = rand();
    if (roll < 0.34) {
      const shower = job.fixtures.find((fixture) => fixture.kind === "shower");
      if (shower) shower.kind = "bathtub";
    } else if (roll < 0.67) {
      const lav = job.fixtures.find((fixture) => fixture.kind === "lavatory");
      if (lav && lav.outlet === "wall") lav.z = shiftInches(lav.z, rand() < 0.5 ? -2 : 2);
    }
    job.name = `variant ${index + 1}`;
    out.push({
      name: `v${index + 1} j${joist} s${stud} sp${job.joistSpacingIn}`,
      job,
    });
  }
  return out;
}

function shiftInches(value: string, delta: number): string {
  const inches = (parseFeet(value) ?? 0) + delta;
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

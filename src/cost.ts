/**
 * Costs the routers use to pick a plan. Rules are not in this list: a weight
 * only changes which legal plan wins. The defaults are the numbers the search
 * and the classic scorer already used.
 */
export interface CostWeights {
  /** Inches of lane pipe. */
  laneLength: number;
  /** Inches of classic pipe. */
  classicLength: number;
  /** Lane heading change. */
  laneFitting: number;
  /** Classic fitting, each one on the built run. */
  classicFitting: number;
  /** Lane stud bore. */
  stud: number;
  /** Lane new joist bore. Ignored when a new bore is refused outright. */
  laneBore: number;
  /** Classic new joist bore. */
  classicBore: number;
  /** Lane plate drop. */
  plate: number;
  /** Extra lane cost when a vent bores a stud. */
  ventBore: number;
  /** Per inch a dry vent climbs after it is already high enough. */
  ventClimb: number;
  /** Lane cost of opening another stack tie. The branch cost. */
  stackTie: number;
  /** Classic cost of each riser past the first. */
  riser: number;
  /** Classic cost per inch of riser. */
  riserInch: number;
  red: number;
  amber: number;
  bump: number;
  clash: number;
  reframe: number;
  /** Credit for an existing hole the classic scorer reuses. */
  reuse: number;
}

export const BASE_WEIGHTS: CostWeights = {
  laneLength: 0.03,
  classicLength: 0.01,
  laneFitting: 6,
  classicFitting: 2,
  stud: 16,
  laneBore: 96,
  classicBore: 24,
  plate: 3,
  ventBore: 24,
  ventClimb: 0.85,
  stackTie: 48,
  riser: 80,
  riserInch: 0.35,
  red: 1000,
  amber: 18,
  bump: 450,
  clash: 4000,
  reframe: 72,
  reuse: 80,
};

const KEYS = Object.keys(BASE_WEIGHTS) as (keyof CostWeights)[];

function mulberry(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * One seeded set. Each cost moves by up to `span` (0.3 is ±30%, 0.5 is ±50%),
 * and each cost gets its own factor so they do not all slide together.
 */
export function scaleWeights(seed: number, span: number): CostWeights {
  const rand = mulberry(seed);
  const next = { ...BASE_WEIGHTS };
  for (const key of KEYS) {
    const factor = 1 + (rand() * 2 - 1) * span;
    next[key] = BASE_WEIGHTS[key] * factor;
  }
  return next;
}

export function weightSets(): { name: string; weights: CostWeights }[] {
  return [
    { name: "base", weights: BASE_WEIGHTS },
    { name: "w1 ±30%", weights: scaleWeights(1, 0.3) },
    { name: "w2 ±30%", weights: scaleWeights(2, 0.3) },
    { name: "w3 ±50%", weights: scaleWeights(3, 0.5) },
    { name: "w4 ±50%", weights: scaleWeights(4, 0.5) },
  ];
}

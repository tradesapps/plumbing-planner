import { checkFamily } from "./audit";
import {
  best,
  directions,
  search,
  type Corridor,
  type Scheme,
  type Path,
} from "./mixed";
import { instructions, reconstruct } from "./check";
import { separation } from "./interference";
import type { Option3 } from "./catalog";

export type Challenge = {
  id: string;
  group: string;
  s: Scheme;
  gate: Corridor | null;
};
export function verifyReturn(
  path: Path,
  gate: Corridor | null,
): Option3 | null {
  const build = instructions(path),
    s = path.s;
  const check = reconstruct(s, build);
  if (!check.agrees) return null;
  const x = check.centers[1].x;
  if (gate && (x < gate.left || x > gate.right)) return null;
  const clearance = separation(check);
  return clearance.separate
    ? { s, build, check, clearance, sign: path.b.sign, roll: path.b.roll }
    : null;
}
export function findReturn(q: Challenge, step: number) {
  const found = search(q.s, step, q.gate ?? undefined);
  let screened = 0;
  for (const { path } of found) {
    screened++;
    const p = verifyReturn(path, q.gate);
    if (p) return { screened, candidates: found.length, p };
  }
  return { screened, candidates: found.length, p: null };
}
export function gradeReturn(q: Challenge, budget = 5000) {
  const { s, gate } = q;
  return checkFamily(
    s.turns,
    s.source,
    s.end,
    s.x,
    s.x,
    budget,
    24,
    gate ?? undefined,
  );
}

export function recoverReturn(q: Challenge, limit = 4096) {
  if (!Number.isSafeInteger(limit) || limit < 0 || limit > 4096)
    throw Error("Invalid work limit");
  let probes = 0,
    screened = 0;
  const options: Option3[] = [];
  const { s, gate } = q;
  const proof = checkFamily(
    s.turns,
    s.source,
    s.end,
    s.x,
    s.x,
    limit,
    24,
    gate ?? undefined,
    (roll) => {
      probes++;
      for (const b of directions(s, roll)) {
        const fit = best(s, b, gate ?? undefined);
        if (!fit) continue;
        screened++;
        const p = verifyReturn(fit.path, gate);
        if (p) {
          options.push(p);
          return true;
        }
      }
      return false;
    },
  );
  const p = options[0] ?? null;
  return {
    proof,
    probes,
    screened,
    p,
    status: p ? ("witness" as const) : proof.status,
  };
}

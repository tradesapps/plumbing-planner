import { checkFamily } from "./audit";
import { directions, best } from "./mixed";
import type { Option3 } from "./catalog";
import { verifyReturn, type Challenge } from "./return-batch";
export function shoulder(q: Challenge, limit = 4096) {
  if (!Number.isSafeInteger(limit) || limit < 0 || limit > 4096)
    throw Error("Check work limit");
  const { s, gate } = q;
  const frame = { left: 28.75, right: 43.25 };
  const corridor = { ...(gate ?? frame), shoulder: 1.5 };
  let tried = 0;
  const found: Option3[] = [];
  const proof = checkFamily(
    s.turns,
    s.source,
    s.end,
    s.x,
    s.x,
    limit,
    24,
    corridor,
    (roll) => {
      tried++;
      for (const d of directions(s, roll)) {
        const next = best(s, d, gate ?? undefined, true);
        if (!next) continue;
        const p = verifyReturn(next.path, gate);
        if (!p) continue;
        found.push(p);
        return true;
      }
      return false;
    },
  );
  return {
    proof,
    tried,
    p: found[0] ?? null,
    status: found.length ? ("witness" as const) : proof.status,
  };
}

import { separation } from "./interference";
import { instructions, reconstruct } from "./check";
import { search, type Scheme, type Bend } from "./mixed";
import { fixed } from "../landing/model";
export const control: Omit<Scheme, "turns"> = {
  x: 36,
  startY: 3.9375,
  end: fixed,
  source: "print",
};
export function catalog(
  input = control,
  allowed: Bend[] = [45, 22.5, 60],
  step = 1,
) {
  const rows = [];
  for (const a of allowed)
    for (const b of allowed)
      for (const c of allowed) {
        const s: Scheme = { ...input, turns: [a, b, c] };
        const candidates = search(s, step);
        const reconstructed = candidates.flatMap((q) => {
          const build = instructions(q.path);
          const check = reconstruct(s, build);
          return check.agrees
            ? [
                {
                  s,
                  build,
                  check,
                  clearance: separation(check),
                  sign: q.path.b.sign,
                  roll: q.path.b.roll,
                },
              ]
            : [];
        });
        const passes = reconstructed.filter((p) => p.clearance.separate);
        rows.push({
          s,
          checked: candidates.length,
          replayed: reconstructed.length,
          passes,
          best: passes.at(0),
        });
      }
  return rows;
}
export type Option3 = NonNullable<ReturnType<typeof catalog>[number]["best"]>;

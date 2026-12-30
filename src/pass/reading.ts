import { postRange } from "./post-range";
export const measurements = [
  { name: "As drawn", shift: 0, error: 0 },
  { name: "Last hole 3/32″ deeper", shift: 0, error: 3 / 32 },
  { name: "Last hole ⅛″ deeper", shift: 0, error: 1 / 8 },
  { name: "Between marks · pipe", shift: -1 / 64, error: -7 / 64 },
  { name: "Between marks · allowance", shift: -1 / 128, error: -10 / 256 },
  { name: "Stack shifted 3/64″", shift: 3 / 64, error: 0 },
];
export type Survey = { shift: number; error: number };
export function reading(
  { shift, error }: Survey,
  full: boolean,
  radius: number,
  limit = 256,
) {
  const nominal = postRange(shift, error, full, limit);
  const robust = postRange(shift, error, full, limit, radius);
  const favorable =
    nominal.status === "excluded"
      ? postRange(shift, error, full, limit, radius, true)
      : null;
  const sources = [{ error, trial: nominal }];
  // Test two distinct *realizations* with all other observations equal.
  // Moving both faces as one is crucial. A loose envelope is never a fit.
  if (!robust.witness && favorable?.status !== "excluded" && radius > 0) {
    for (const delta of [-radius, radius]) {
      const offset = error + delta;
      sources.push({
        error: offset,
        trial: postRange(shift, offset, full, limit),
      });
    }
  }
  const success = sources.find((x) => x.trial.witness);
  const failure = sources.find((x) => x.trial.status === "excluded");
  const status: "stable" | "excluded" | "flips" | "unresolved" = robust.witness
    ? "stable"
    : favorable?.status === "excluded"
      ? "excluded"
      : success && failure
        ? "flips"
        : "unresolved";
  const example = robust.witness ?? success?.trial.witness ?? null;
  const gap = example
    ? full
      ? example.extra.reserve
      : example.physical.gap
    : null;
  return {
    full,
    radius,
    nominal,
    robust,
    favorable,
    sources,
    status,
    success,
    failure,
    example,
    gap,
  };
}

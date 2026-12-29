export type MoveOption = {
  key: string;
  label: string;
  distance: number | null;
  lower?: number | null;
  status: string;
};
// Candidates arrive in preference order. A missing witness is never a
// promise that a cheaper / coarser option cannot fit.
export function chooseMovement(options: MoveOption[], cap: number | null) {
  if (cap !== null && (!Number.isFinite(cap) || cap < 0))
    throw Error("Use a nonnegative movement limit.");
  const within = options.filter(
    (x) => x.distance !== null && (cap === null || x.distance <= cap),
  );
  const pick = within[0] ?? null;
  const free = options.find((x) => x.key === "custom");
  const excluded =
    !pick &&
    !!free &&
    (free.status === "empty" ||
      free.status === "blocked" ||
      (cap !== null && free.lower != null && free.lower > cap));
  const saving =
    pick && pick.key !== "custom" && free?.lower != null
      ? Math.max(0, pick.distance! - free.lower)
      : null;
  return { pick, excluded, saving, within };
}

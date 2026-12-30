import {
  ventRecord,
  ventBetween,
  ventChoice,
  type VentTrial,
} from "./vent-choice";

// Each hole remains a single straight circular bore. Its two faces
// translate together in YZ. Separately the rear plane can move inward.
// No fitting, pipe, hand, joint or pose can change after the selection.
function check(t: VentTrial, depth: number, r: number) {
  const { row } = t.q;
  const wall = t.over.corners[1].z + depth - r - 1.5;
  const gap = row.physical.gap - r;
  const reserve = row.extra.reserve - r;
  const wood = Math.min(...row.posts.map((p) => p.wood)) - r;
  if (
    Math.abs(t.over.corners[1].z + t.over.extra - 1.5 - t.over.wall) > 1e-9 ||
    wood < 0
  )
    throw Error("Outside rear-plane test");
  const pass =
    t.seat?.pass && row.fixed.status !== "blocked" && wall >= 0 && gap >= 0;
  const status = !pass ? "blocked" : reserve < 0 ? "allowance" : "conditional";
  return { t, wall, gap, reserve, wood, status } as const;
}
export function ventSurvey(
  depth: number,
  r: number,
  held: boolean,
  limit = 2048,
) {
  if (
    ![0, 1 / 128, 1 / 64, 1 / 32, 1 / 16].includes(r) ||
    depth - r < 1.5 ||
    depth > 1.75
  )
    throw Error("Unsupported survey");
  const nominal = ventChoice(depth, 128, held);
  const baseline = check(nominal.selected, depth, r);
  const shallow = depth - r;
  const pin = held
    ? check(ventChoice(shallow, 16, true).initial, depth, r)
    : null;
  const search = (full: boolean) => {
    if (pin) {
      const ok =
        pin.status === "conditional" || (!full && pin.status === "allowance");
      const failed =
        pin.t.floor > shallow + 1e-10 ||
        (full ? pin.reserve : pin.gap) < -1e-10;
      return {
        match: ok ? pin : null,
        status: ok ? "found" : failed ? "excluded" : "unfinished",
      } as const;
    }
    const result = ventBetween(shallow, full, limit, r);
    const match = result.t ? check(result.t, depth, r) : null;
    if (
      match &&
      (match.status === "blocked" || (full && match.status !== "conditional"))
    )
      throw Error("Reading check failed");
    return { match, status: result.range.status };
  };
  const full = search(true);
  const physical = full.match ? full : search(false);
  return {
    main: nominal.main,
    depth,
    r,
    held,
    baseline,
    full,
    physical,
    best: full.match ?? physical.match,
  };
}

export type Survey = ReturnType<typeof ventSurvey>;
export function surveyPacket(depth: number, r: number, held: boolean) {
  const { main, best } = ventSurvey(depth, r, held);
  if (!best || best.status !== "conditional")
    throw Error("No joint survey pass");
  const { t, wall, gap, reserve } = best;
  return {
    ...ventRecord(main, t, held),
    survey: {
      depth,
      r,
      held,
      cut: t.cut,
      wall,
      gap,
      reserve,
      assumption:
        "Fixed layout for every hole translation in each YZ disk and rear plane movement within the reading radius. Both faces move together. B was set at minimum depth.",
    },
  };
}

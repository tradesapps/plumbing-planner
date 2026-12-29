import { type EndChoice, sharedConnector, simple } from "./shared-connector";
import { build } from "./model";
import type { Session } from "./session";
import type { Span } from "./segment";
import type { TwoRequest } from "./two-cuts";
import type { Errors } from "./two-error";
import { cutRegion, intersectDisks, pairedTicks } from "./two-covered";
import { heldRegion } from "./held-cuts";
import { placeOutlet, type PlaceOutlet } from "./outlet-proposal";

export function sharedPieces(
  s: Session,
  ends: EndChoice[],
  r: TwoRequest,
  e: Errors,
  connector?: number,
) {
  if (connector !== undefined && !Number.isFinite(connector))
    throw Error("Use a finite connector cut.");
  const base = sharedConnector(s, ends, r, e);
  const { span: connectorOnly, held } = base;
  const empty = (failure: string, span: Span | null = null) => ({
    held,
    failure,
    connectorOnly,
    span,
    plan: null,
    tape: null,
  });
  if (!base.plan) return empty(base.failure);
  const bounds = (i: number) => ({ ...r, axis: ends[i].axis });
  let span: Span, section: (c: number) => Span;
  const areas = held
    ? []
    : ends.map(({ point }, i) => cutRegion(s, point, bounds(i), e));
  const reason =
    "One connector can serve both targets, but they need different outlet cuts.";
  if (held) {
    span = base.span;
    const [[a, b], [c, d]] = base.plan.choices.map((x) => x.interval);
    const lo = Math.max(a, c),
      hi = Math.min(b, d);
    if (lo > hi + 1e-12) return empty(reason);
    section = () => (lo <= hi ? [lo, hi] : [(lo + hi) / 2, (lo + hi) / 2]);
  } else {
    // Each end uses its own worst roll. Both use X = D+cL, Y = sn L.
    const [left, right] = areas.map((x) => x.disks!);
    const { ds, slice } = intersectDisks({
      ...left,
      centers: [...left.centers, ...right.centers],
    });
    if (!ds.length) return empty(reason);
    const { f } = left,
      low = Math.min(...ds),
      high = Math.max(...ds);
    span = [low - 2 * f, high - 2 * f];
    section = (cut) => {
      const [a, b] = slice(Math.max(low, Math.min(high, cut + 2 * f)))!;
      return [a - f, b - f];
    };
  }
  const cut = connector ?? simple(span).cut;
  if (cut < span[0] || cut > span[1])
    return empty("Selected connector outside the shared range.", span);
  function makePlan(cut: number, outlet: number) {
    const interval = section(cut);
    const commands: PlaceOutlet[] = [];
    let state = s;
    const choices = ends.map(({ point }, i) => {
      let cmd: PlaceOutlet;
      if (!held && i === 0)
        cmd = { ...areas[0].preview!(cut, outlet).cmd, pin: "pipe" };
      else {
        const region = heldRegion(state, point, bounds(i), e);
        if (!region.witness) throw Error("Shared outlet did not replay.");
        cmd = region.witness(outlet).cmd;
      }
      state = placeOutlet(state, cmd);
      commands.push(cmd);
      const m = build(state.pose);
      if (
        Math.abs(m.cut - cut) > 1e-10 ||
        Math.abs(m.tailCut! - outlet) > 1e-10
      )
        throw Error("Replay changed a shared cut.");
      return state.pose;
    });
    if (
      choices[0].gap !== choices[1].gap ||
      choices[0].tail !== choices[1].tail
    )
      throw Error("Roll must keep both lengths identical.");
    return {
      connector: cut,
      interval,
      outlet,
      choices,
      replay: { start: s, commands },
    };
  }
  const plan = makePlan(cut, simple(section(cut)).cut);
  const checks = held
    ? ends.map(({ point }, i) => heldRegion(s, point, bounds(i), e))
    : [];
  const score = (c: number, l: number) =>
    held
      ? Math.max(...checks.map((x) => x.witness!(l).range.position!.miss ** 2))
      : Math.max(...areas.map((x) => x.score!(c, l)));
  const tape = pairedTicks(
    { span, section, score, preview: makePlan },
    held || connector !== undefined ? cut : undefined,
  );
  return { held, connectorOnly, failure: null, span, plan, tape };
}

import { build, fixedBy } from "./model";
import { heldRegion } from "./held-cuts";
import { cutRegion } from "./two-covered";
import type { Session } from "./session";
import type { TwoRequest } from "./two-cuts";
import type { Errors } from "./two-error";
import type { Span } from "./segment";
import { placeOutlet, type PlaceOutlet } from "./outlet-proposal";
export type EndChoice = { point: number[]; axis: number[] };

export function simple([a, b]: Span) {
  const mid = (a + b) / 2;
  for (const denominator of [16, 32, 64, 128]) {
    const cut = Math.round(mid * denominator) / denominator;
    if (cut >= a && cut <= b) return { cut, denominator };
  }
  return { cut: mid, denominator: null };
}
export function sharedConnector(
  s: Session,
  ends: EndChoice[],
  bounds: TwoRequest,
  e: Errors,
) {
  if (
    !Array.isArray(ends) ||
    ends.length !== 2 ||
    ends.some((x) => !x || !Array.isArray(x.axis) || !Array.isArray(x.point)) ||
    bounds.degrees === undefined
  )
    throw Error("Supply two ends and a direction allowance.");
  if (fixedBy(s.locks, "last")) throw Error("The last bend must remain free.");
  const held = !!fixedBy(s.locks, "pipe");
  const length = build(s.pose).cut;
  const limits = (i: number) => ({ ...bounds, axis: ends[i].axis });
  // Never remove a pin, even in the comparison. Already-held jobs
  // have a singleton projection wherever that exact piece can work.
  const coverage = ends.map(({ point }, i) => {
    if (!held) {
      const area = cutRegion(s, point, limits(i), e);
      return { span: area.span, reason: area.failure, area };
    }
    const x = heldRegion(s, point, limits(i), e);
    return {
      span: x.span ? ([length, length] as Span) : null,
      reason: x.failure,
      area: null,
    };
  });
  const windows = coverage.map(({ span, reason }) => ({ span, reason }));
  const empty = (failure: string) => ({
    held,
    windows,
    span: null,
    plan: null,
    failure,
  });
  const [a, b] = windows;
  if (!a.span || !b.span)
    return empty(
      (held ? "Held connector misses " : "No connector covers ") +
        (!a.span && !b.span ? "both ends" : !a.span ? "A" : "B"),
    );
  const span: Span = [
    Math.max(a.span[0], b.span[0]),
    Math.min(a.span[1], b.span[1]),
  ];
  if (span[0] > span[1])
    return empty(
      "Each end is covered separately but the connector ranges are disjoint.",
    );
  const { cut, denominator } = simple(span);
  const commands: PlaceOutlet[] = [];
  let state = s;
  const choices = ends.map(({ point }, i) => {
    const area = coverage[i].area;
    let cmd: PlaceOutlet, interval: Span;
    if (i === 0 && area?.span) {
      interval = area.section(cut);
      const choice = area.preview(cut, simple(interval).cut);
      cmd = { ...choice.cmd, pin: "pipe" };
    } else {
      const range = heldRegion(state, point, limits(i), e);
      if (!range.span) throw Error("Could not reproduce the shared connector.");
      interval = range.span;
      cmd = range.witness(simple(interval).cut).cmd;
    }
    state = placeOutlet(state, cmd);
    commands.push(cmd);
    if (Math.abs(build(state.pose).cut - cut) > 1e-10)
      throw Error("Connector changed on replay.");
    return {
      interval,
      outlet: cmd.cut,
      denominator: simple(interval).denominator,
      pose: state.pose,
    };
  });
  return {
    held,
    windows,
    span,
    failure: null,
    plan: {
      connector: cut,
      denominator,
      choices,
      replay: { start: s, commands },
    },
  };
}

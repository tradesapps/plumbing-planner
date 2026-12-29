import { connectorTurn, tryConnectorTurn } from "./connector-turn";
import { fixedTurn, tryFixedTurn } from "./fixed-turn";
import { cutWindow } from "./cut-window";
import { fallError } from "./fall-error";
import { build, fixedBy } from "./model";
import { adopt, type Session } from "./session";
import type { Limits } from "./fall-aim";

export type LabRequest = {
  firstError?: number;
  limits: Limits;
  minimum: number;
  error: number;
  saw: number;
  maxCut: number;
};
export type Mode = "existing" | "new";

export function connectorBlock(s: Session) {
  if (!s.outlet) return "Remember the outlet you want to reach.";
  if (!fixedBy(s.locks, "first"))
    return "Pin the first elbow or record it as installed.";
  if (fixedBy(s.locks, "last"))
    return "The second elbow is held. No free turn remains.";
  return "";
}

export function planConnector(s: Session, r: LabRequest) {
  const blocked = connectorBlock(s);
  if (blocked) throw Error(blocked);
  const existing = fixedTurn(s, r.minimum, r.limits, r.error);
  const held = !!fixedBy(s.locks, "pipe");
  const replacement = held ? undefined : connectorTurn(s, r);
  const current = build(s.pose).cut;
  const reuse = existing.choices.find((c) => c.status === "covered");
  const resize = replacement?.choices.find((c) => c.verified);
  return {
    source: s,
    request: r,
    current,
    held,
    existing,
    replacement,
    reuse,
    resize,
  };
}
export type Plan = ReturnType<typeof planConnector>;

export function previewConnector(
  s: Session,
  plan: Plan,
  mode: Mode,
  turn: number,
  length?: number,
) {
  if (s !== plan.source)
    throw Error("Assembly changed. Compare the connector again.");
  if (mode === "existing" && length !== undefined)
    throw Error("The measured cut stays fixed.");
  const r = { ...plan.request, cut: length };
  const pose =
    mode === "existing"
      ? tryFixedTurn(s, r.minimum, r.limits, r.error, turn).pose
      : tryConnectorTurn(s, r, turn);
  const saw = mode === "existing" ? 0 : r.saw;
  const cut = build(pose).cut;
  const range = mode === "new" ? cutWindow(s, { ...r, cut }, turn) : undefined;
  const checks = [...new Set([-saw, saw])].map((delta) => {
    const check = fallError(
      { ...s, pose: { ...pose, gap: pose.gap + delta } },
      r.minimum,
      0,
      r.error,
      r.limits,
    );
    if (
      !check.connector.meets ||
      !check.exit.meets ||
      !check.end?.upper ||
      check.end.status !== "covered"
    )
      throw Error("Replay was inconclusive. Keep the accepted assembly.");
    return { cut: cut + delta, ...check.end.upper };
  });
  return { mode, turn, pose, cut, range, checks };
}

export function keepConnector(
  s: Session,
  plan: Plan,
  mode: Mode,
  turn: number,
  pin = false,
  length?: number,
) {
  const { pose } = previewConnector(s, plan, mode, turn, length);
  return adopt(s, pose, pin ? "pipe" : undefined);
}
